import type { BrantaCryptoProvider } from '../classes/brantaCryptoProvider.js';
import { WEB_CRYPTO_UNAVAILABLE_MESSAGE } from '../classes/aesEncryption.js';
import { AesEncryptionService } from '../classes/aesEncryptionService.js';
import { BrantaApiOptions } from '../classes/brantaApiOptions.js';
import { BrantaEnvironment } from '../enums/brantaEnvironment.js';
import {
  DestinationType,
  isSecretKeyAddressType,
  isSolanaType,
  isTonType,
  isTronType,
} from '../enums/destinationType.js';
import { BrantaPaymentException, BrantaPaymentExceptionReason } from '../exceptions/brantaPaymentException.js';
import { IncompleteError } from '../exceptions/incompleteError.js';
import {
  getBaseUrl,
  getDerivedKeyType,
  isBolt12,
  normalizeDerivedKeyValue,
  toNormalizedHash,
  toUrlFragment,
} from '../extensions/brantaExtensions.js';
import { GuidSecretGenerator } from '../classes/guidSecretGenerator.js';
import { PaymentBuilder } from '../classes/paymentBuilder.js';
import { detectDestinationType, QRParser } from '../classes/qrParser.js';
import { IAesEncryption } from '../interfaces/iAesEncryption.js';
import { IBrantaClient } from '../interfaces/iBrantaClient.js';
import { IBrantaService } from '../interfaces/iBrantaService.js';
import { ISecretGenerator } from '../interfaces/iSecretGenerator.js';
import { Destination } from '../models/destination.js';
import { Payment } from '../models/payment.js';
import { VerifyResult, VerifyStatus } from '../models/verifyResult.js';
import { BrantaClient } from './brantaClient.js';
import { foldDescriptionIntoMetadata, liftDescriptionFromMetadata } from './serialization.js';

class TamperedError extends Error {
  constructor() {
    super();
    this.name = 'TamperedError';
  }
}

const matchedDestinationsFrom = (payments: Payment[]) =>
  payments.flatMap((payment) =>
    payment.destinations.filter((destination) => destination.isEncrypted === false),
  );

const toVerifyResult = (payments: Payment[], verifyUrl: string): VerifyResult =>
  payments.length === 0
    ? { status: VerifyStatus.Unknown, verifyUrl }
    : {
        status: VerifyStatus.Match,
        payments,
        matchedDestinations: matchedDestinationsFrom(payments),
        verifyUrl,
      };

// Encrypt and post this copy. A failed post must leave the caller's Payment reusable.
const copyPayment = (payment: Payment): Payment => {
  return {
    ...payment,
    destinations: payment.destinations.map((destination) => ({ ...destination })),
    parentPlatform: payment.parentPlatform === undefined ? undefined : { ...payment.parentPlatform },
    brand: payment.brand === undefined ? undefined : { ...payment.brand },
  };
};

const addressesMatch = (a: string, b: string, caseSensitive = false): boolean => {
  // Solana and Tron addresses are base58 and TON addresses are base64url, so compare them exactly. Skip the bech32 and 0x folds: a base58 address can begin with "bc1".
  if (caseSensitive) return a === b;
  const isBech32 = (v: string): boolean => /^(bc|tb|bcrt)1/i.test(v);
  if (isBech32(a) && isBech32(b)) return a.toLowerCase() === b.toLowerCase();
  if (a.toLowerCase().startsWith('0x') && b.toLowerCase().startsWith('0x')) {
    return a.toLowerCase() === b.toLowerCase();
  }
  return a === b;
};

const secretKeyDestinations = (parser: QRParser) =>
  parser.destinations.filter((d) => d.secretKey === true && d.value.trim() !== '');

/** Visible secret-key address in the QR, if any. Multiple must agree or the QR is tampered. */
const uniformOnChainAddress = (parser: QRParser): string | undefined => {
  const addresses = secretKeyDestinations(parser).map((d) => d.value);
  if (addresses.length === 0) return undefined;
  const first = addresses[0]!;
  for (const address of addresses.slice(1)) {
    if (!addressesMatch(first, address)) {
      throw new TamperedError();
    }
  }
  return first;
};

/** The values that are looked up and bound by a key derived from them, each one once. */
const derivedKeyValues = (parser: QRParser): string[] => [
  ...new Set(
    parser.destinations
      .filter((d) => getDerivedKeyType(d.value) !== undefined)
      .map((d) => normalizeDerivedKeyValue(d.value)),
  ),
];

/**
 * The values of a `bitcoin:` URI that names no address, such as `bitcoin:?lno=…`. Empty unless one of them is a BOLT12
 * offer and every one is a derived-key value, so an on-chain address beside them is never skipped.
 */
const addresslessOfferValues = (parser: QRParser): string[] => {
  if (parser.destination !== '') return [];
  const values = parser.destinations.map((d) => d.value).filter((value) => value !== '');
  const offerOnly = values.some(isBolt12) && values.every((value) => getDerivedKeyType(value) !== undefined);
  return offerOnly ? derivedKeyValues(parser) : [];
};

/** Types this scan may decrypt. One ERC-681, Solana Pay, `tron:`, or `ton://transfer` rail, or bitcoin. */
const expectedSecretKeyTypes = (parser: QRParser): ReadonlySet<DestinationType> | undefined => {
  if (parser.expectedSecretKeyTypes === undefined || parser.expectedSecretKeyTypes.length === 0) {
    return undefined;
  }
  return new Set(parser.expectedSecretKeyTypes);
};

export interface BrantaServiceOptions extends BrantaApiOptions {
  environment: BrantaEnvironment;
  crypto?: BrantaCryptoProvider;
  fetchImpl?: typeof fetch;
  /**
   * Wall-clock limit for each HTTP call (verify, addPayment, health check), in milliseconds.
   * Default 30000. A lookup that times out is `incomplete`. A post that times out throws.
   */
  timeoutMs?: number;
}

interface BrantaServiceDependencies {
  client?: IBrantaClient;
  aesEncryption?: IAesEncryption;
  secretGenerator?: ISecretGenerator;
}

export class BrantaService implements IBrantaService {
  private readonly defaultOptions: BrantaApiOptions;
  private readonly client: IBrantaClient;
  private readonly aesEncryption: IAesEncryption;
  private readonly secretGenerator: ISecretGenerator;
  private readonly crypto?: BrantaCryptoProvider;

  constructor(options: BrantaServiceOptions, deps: BrantaServiceDependencies = {}) {
    this.defaultOptions = options;
    this.crypto = options.crypto;
    this.client = deps.client ?? new BrantaClient(this.defaultOptions, options.fetchImpl, this.crypto, options.timeoutMs);
    this.aesEncryption = deps.aesEncryption ?? new AesEncryptionService(this.crypto);
    this.secretGenerator = deps.secretGenerator ?? new GuidSecretGenerator(this.crypto);
  }

  createPaymentBuilder(): PaymentBuilder {
    return new PaymentBuilder(this.crypto);
  }

  async verify(input: string, options?: BrantaApiOptions, signal?: AbortSignal): Promise<VerifyResult> {
    const parser = new QRParser(input);
    const [offer, ...besideOffer] = addresslessOfferValues(parser);
    const lookup = parser.onChainEncryptionText ?? offer ?? parser.destination ?? '';

    try {
      const expectedOnChainAddress = uniformOnChainAddress(parser);

      if (parser.hasUnverifiableInstruction) {
        return { status: VerifyStatus.Unknown, verifyUrl: this.buildVerifyUrl(options, lookup) };
      }

      if (parser.hasBrantaParams()) {
        const additionalValues = derivedKeyValues(parser);
        if (expectedOnChainAddress === undefined && additionalValues.length === 0) {
          return { status: VerifyStatus.Unknown, verifyUrl: this.buildVerifyUrl(options, lookup) };
        }
        const { payments, verifyUrl } = await this.lookupByBrantaId(
          parser.onChainEncryptionText!,
          parser.onChainEncryptionSecret,
          additionalValues,
          expectedOnChainAddress,
          expectedSecretKeyTypes(parser),
          options,
          signal,
        );
        return toVerifyResult(payments, verifyUrl);
      }

      const destination = offer ?? parser.destination!;
      if (getDerivedKeyType(destination) === undefined) {
        return { status: VerifyStatus.Unknown, verifyUrl: this.buildVerifyUrl(options, destination) };
      }

      const { payments, verifyUrl } = await this.lookupByDerivedKey(destination, besideOffer, options, signal);
      return toVerifyResult(payments, verifyUrl);
    } catch (err) {
      if (err instanceof TamperedError) {
        return { status: VerifyStatus.Tampered, verifyUrl: this.buildVerifyUrl(options, lookup) };
      }
      if (err instanceof IncompleteError) {
        return { status: VerifyStatus.Incomplete, verifyUrl: this.buildVerifyUrl(options, lookup) };
      }
      throw err;
    }
  }

  private async lookupByBrantaId(
    lookupValue: string,
    encryptionKey: string | undefined,
    additionalHashValues: string[],
    expectedOnChainAddress: string | undefined,
    expectedOnChainTypes: ReadonlySet<DestinationType> | undefined,
    options: BrantaApiOptions | undefined,
    signal: AbortSignal | undefined,
  ): Promise<{ payments: Payment[]; verifyUrl: string }> {
    const payments = await this.client.getPayments(lookupValue, options, signal);

    const keys: Record<string, string> = {};
    const bound: Payment[] = [];
    for (const payment of payments) {
      const onChainBound = await this.decryptDestinations(
        payment,
        encryptionKey,
        keys,
        expectedOnChainAddress,
        expectedOnChainTypes,
      );
      let hashesBound = true;
      for (const value of additionalHashValues) {
        if (!(await this.decryptDerivedKeyDestinations(payment, value, keys))) hashesBound = false;
      }
      const hasPayableInstruction = expectedOnChainAddress !== undefined || additionalHashValues.length > 0;
      if (hasPayableInstruction && onChainBound && hashesBound) bound.push(payment);
    }

    return { payments: bound, verifyUrl: this.buildVerifyUrl(options, lookupValue, keys) };
  }

  private async decryptDerivedKeyDestinations(
    payment: Payment,
    plainValue: string,
    keys: Record<string, string>,
  ): Promise<boolean> {
    const derivedType = getDerivedKeyType(plainValue);
    if (derivedType === undefined) return false;

    const normalizedValue = normalizeDerivedKeyValue(plainValue);
    const key = await toNormalizedHash(normalizedValue, this.crypto);
    let bound = false;
    for (const destination of payment.destinations) {
      if (destination.isEncrypted === false || destination.type !== derivedType) continue;
      let decrypted: string;
      try {
        decrypted = await this.aesEncryption.decrypt(destination.value, key);
      } catch (err) {
        if (err instanceof Error && err.message.includes(WEB_CRYPTO_UNAVAILABLE_MESSAGE)) {
          throw new BrantaPaymentException(
            'Unable to verify this payment: encryption is not available in this environment.',
            BrantaPaymentExceptionReason.CryptoUnavailable,
          );
        }
        // Key didn't match this destination — leave it encrypted.
        continue;
      }
      if (decrypted.toLowerCase() !== normalizedValue) {
        throw new TamperedError();
      }
      destination.value = decrypted;
      destination.isEncrypted = false;
      if (destination.id !== undefined && !(destination.id in keys)) {
        keys[destination.id] = key;
      }
      await this.tryDecryptMetadata(payment, destination, key);
      bound = true;
    }
    return bound;
  }

  /** Looks up by `destinationValue`. A payment counts only if it binds that value and every one in `alsoBind`. */
  private async lookupByDerivedKey(
    destinationValue: string,
    alsoBind: string[],
    options?: BrantaApiOptions,
    signal?: AbortSignal,
  ): Promise<{ payments: Payment[]; verifyUrl: string }> {
    const normalizedDestination = normalizeDerivedKeyValue(destinationValue);
    const lookupValue = await this.aesEncryption.encrypt(
      normalizedDestination,
      await toNormalizedHash(normalizedDestination, this.crypto),
      true,
    );

    const payments = await this.client.getPayments(lookupValue, options, signal);

    const keys: Record<string, string> = {};
    const bound: Payment[] = [];
    for (const payment of payments) {
      let allBound = true;
      for (const value of [normalizedDestination, ...alsoBind]) {
        if (!(await this.decryptDerivedKeyDestinations(payment, value, keys))) allBound = false;
      }
      if (allBound) bound.push(payment);
    }

    return { payments: bound, verifyUrl: this.buildVerifyUrl(options, lookupValue, keys) };
  }

  private async decryptDestinations(
    payment: Payment,
    encryptionKey: string | undefined,
    keys: Record<string, string>,
    expectedOnChainAddress?: string,
    expectedOnChainTypes?: ReadonlySet<DestinationType>,
  ): Promise<boolean> {
    let onChainBound = expectedOnChainAddress === undefined;
    let decryptedExpectedRail = false;
    for (const destination of payment.destinations) {
      if (destination.isEncrypted === false) continue;
      destination.isEncrypted = true;

      if (destination.type === undefined || !isSecretKeyAddressType(destination.type)) continue;
      // Outside this scan's destination type — leave encrypted.
      if (expectedOnChainTypes !== undefined && !expectedOnChainTypes.has(destination.type)) continue;
      if (encryptionKey === undefined) continue;
      let decrypted: string;
      try {
        decrypted = await this.aesEncryption.decrypt(destination.value, encryptionKey);
      } catch (err) {
        if (err instanceof Error && err.message.includes(WEB_CRYPTO_UNAVAILABLE_MESSAGE)) {
          throw new BrantaPaymentException(
            'Unable to verify this payment: encryption is not available in this environment.',
            BrantaPaymentExceptionReason.CryptoUnavailable,
          );
        }
        // Key didn't match this destination — leave it encrypted.
        continue;
      }
      decryptedExpectedRail = true;
      // A decrypted value that is not the scanned address stays encrypted.
      if (
        expectedOnChainAddress !== undefined &&
        !addressesMatch(
          decrypted,
          expectedOnChainAddress,
          isSolanaType(destination.type) || isTronType(destination.type) || isTonType(destination.type),
        )
      ) {
        continue;
      }
      if (expectedOnChainAddress !== undefined) onChainBound = true;
      destination.value = decrypted;
      destination.isEncrypted = false;
      if (destination.id !== undefined && !(destination.id in keys)) {
        keys[destination.id] = encryptionKey;
      }
      await this.tryDecryptMetadata(payment, destination, encryptionKey);
    }
    // Tampered only when a destination of the scanned type decrypted and none matched the address.
    if (expectedOnChainAddress !== undefined && !onChainBound && decryptedExpectedRail) {
      throw new TamperedError();
    }
    return onChainBound;
  }

  private async tryDecryptMetadata(payment: Payment, destination: Destination, keyUsed: string): Promise<void> {
    if (destination.encryptedDek === undefined || payment.metadata == null || payment.isMetadataDecrypted) return;
    try {
      const dek = await this.aesEncryption.decrypt(destination.encryptedDek, keyUsed);
      payment.metadata = await this.aesEncryption.decrypt(payment.metadata, dek);
      payment.isMetadataDecrypted = true;
      liftDescriptionFromMetadata(payment);
    } catch {
      // DEK decryption failed — leave metadata as-is.
    }
  }

  async addPayment(
    payment: Payment,
    options?: BrantaApiOptions,
    signal?: AbortSignal,
  ): Promise<{ payment: Payment; secret: string; verifyUrl: string }> {
    const submitted = copyPayment(payment);
    foldDescriptionIntoMetadata(submitted);
    let dek: string | undefined;
    if (submitted.metadata != null && submitted.destinations.length > 0) {
      dek = this.secretGenerator.generate();
      submitted.metadata = await this.aesEncryption.encrypt(submitted.metadata, dek, false);
    }

    const secret = this.secretGenerator.generate();
    const encryptedToKey: Record<string, string> = {};

    for (const destination of submitted.destinations) {
      if (destination.id === undefined) {
        destination.id = (this.crypto ?? globalThis.crypto).randomUUID();
      }

      const type = destination.type ?? detectDestinationType(destination.value);
      if (destination.type === undefined && type !== undefined) destination.type = type;

      if (type !== undefined && isSecretKeyAddressType(type)) {
        destination.value = await this.aesEncryption.encrypt(destination.value, secret, this.secretGenerator.deterministicNonce);
        encryptedToKey[destination.value] = secret;
        if (dek !== undefined) {
          destination.encryptedDek = await this.aesEncryption.encrypt(dek, secret, false);
        }
      } else {
        const derivedType = getDerivedKeyType(destination.value);
        if (derivedType === undefined) {
          throw new BrantaPaymentException(`destination type '${destination.type}' cannot be encrypted`);
        }
        const normalizedValue = normalizeDerivedKeyValue(destination.value);
        const key = await toNormalizedHash(normalizedValue, this.crypto);
        destination.value = await this.aesEncryption.encrypt(normalizedValue, key, true);
        encryptedToKey[destination.value] = key;
        if (dek !== undefined) {
          destination.encryptedDek = await this.aesEncryption.encrypt(dek, key, false);
        }
      }
    }

    const responsePayment = await this.client.postPayment(submitted, options, signal);
    if (!responsePayment) {
      throw new BrantaPaymentException('No payment returned from server.');
    }

    const keys: Record<string, string> = {};
    for (const d of responsePayment.destinations) {
      if (d.id !== undefined && d.value in encryptedToKey) {
        keys[d.id] = encryptedToKey[d.value]!;
      }
    }

    const primaryValue = submitted.destinations[0]?.value ?? '';
    const verifyUrl = this.buildVerifyUrl(options, primaryValue, keys);

    return { payment: responsePayment, secret, verifyUrl };
  }

  isApiKeyValid(options?: BrantaApiOptions, signal?: AbortSignal): Promise<boolean> {
    return this.client.isApiKeyValid(options, signal);
  }

  private buildVerifyUrl(options: BrantaApiOptions | undefined, paymentLookup: string, keys?: Record<string, string>): string {
    const baseUrl = getBaseUrl(this.defaultOptions, options);
    let url = `${baseUrl}/v2/verify/${encodeURIComponent(paymentLookup)}`;
    if (keys && Object.keys(keys).length > 0) {
      url += toUrlFragment(keys);
    }
    return url;
  }
}
