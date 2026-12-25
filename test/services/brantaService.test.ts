import { beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals';

import { WEB_CRYPTO_UNAVAILABLE_MESSAGE } from '../../src/classes/aesEncryption.js';
import { BrantaApiOptions } from '../../src/classes/brantaApiOptions.js';
import { BrantaEnvironment } from '../../src/enums/brantaEnvironment.js';
import { DestinationType } from '../../src/enums/destinationType.js';
import { BrantaPaymentException, BrantaPaymentExceptionReason } from '../../src/exceptions/brantaPaymentException.js';
import { IncompleteError } from '../../src/exceptions/incompleteError.js';
import { toNormalizedHash } from '../../src/extensions/brantaExtensions.js';
import { PaymentBuilder } from '../../src/classes/paymentBuilder.js';
import { IAesEncryption } from '../../src/interfaces/iAesEncryption.js';
import { IBrantaClient } from '../../src/interfaces/iBrantaClient.js';
import { ISecretGenerator } from '../../src/interfaces/iSecretGenerator.js';
import { Payment } from '../../src/models/payment.js';
import { VerifyResult, VerifyStatus } from '../../src/models/verifyResult.js';
import { BrantaService, type BrantaServiceOptions } from '../../src/services/brantaService.js';

const expectMatch = (result: VerifyResult): Extract<VerifyResult, { status: 'match' }> => {
  expect(result.status).toBe(VerifyStatus.Match);
  if (result.status !== VerifyStatus.Match) throw new Error('expected match');
  return result;
};

const expectUnknown = (result: VerifyResult): void => {
  expect(result.status).toBe(VerifyStatus.Unknown);
};

const expectTampered = (result: VerifyResult): void => {
  expect(result.status).toBe(VerifyStatus.Tampered);
};

const expectIncomplete = (result: VerifyResult): void => {
  expect(result.status).toBe(VerifyStatus.Incomplete);
};

const BitcoinAddress = '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa';
const EncryptedBitcoinAddress = 'encrypted-bitcoin-address';
const Secret = 'test-secret';
const brantaBitcoinLookup = (secret = Secret) =>
  `bitcoin:${BitcoinAddress}?branta_id=${encodeURIComponent(EncryptedBitcoinAddress)}&branta_secret=${encodeURIComponent(secret)}`;

const UsdtPolygonAddress = '0x278297528c32eCa01295B0d2135984d3442ec963';
const UsdtPolygonAddressLower = UsdtPolygonAddress.toLowerCase();
const SwappedPolygonEvmAddress = '0x1111111111111111111111111111111111111111';
const SiblingUsdtPolygonAddress = '0x2222222222222222222222222222222222222222';
const EncryptedUsdtPolygonAddress = 'encrypted-usdt-polygon-address';
const EncryptedSiblingUsdtPolygonAddress = 'encrypted-sibling-usdt-polygon-address';
const UsdcPolygonAddress = '0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B';
const EncryptedUsdcPolygonAddress = 'encrypted-usdc-polygon-address';
const eip681 = (contract: string, chainId: number, address: string, brantaId: string, secret: string) =>
  `ethereum:${contract}@${chainId}/transfer?address=${address}&uint256=1000000&branta_id=${encodeURIComponent(brantaId)}&branta_secret=${encodeURIComponent(secret)}`;
const brantaUsdtPolygonLookup = (address = UsdtPolygonAddress, secret = Secret) =>
  eip681('0xc2132d05d31c914a87c6611c10748aeb04b58e8f', 137, address, EncryptedUsdtPolygonAddress, secret);
const brantaUsdcPolygonLookup = (address = UsdcPolygonAddress, secret = Secret) =>
  eip681('0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', 137, address, EncryptedUsdcPolygonAddress, secret);

const SwappedEvmAddress = SwappedPolygonEvmAddress;

const UsdtEthereumAddress = '0xBF5550253939187432Ef4dccE8089765d3DCb47f';
const EncryptedUsdtEthereumAddress = 'encrypted-usdt-ethereum-address';
const UsdcEthereumAddress = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
const EncryptedUsdcEthereumAddress = 'encrypted-usdc-ethereum-address';
const brantaUsdtEthereumLookup = (address = UsdtEthereumAddress, secret = Secret) =>
  eip681('0xdAC17F958D2ee523a2206206994597C13D831ec7', 1, address, EncryptedUsdtEthereumAddress, secret);
const brantaUsdcEthereumLookup = (address = UsdcEthereumAddress, secret = Secret) =>
  eip681('0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 1, address, EncryptedUsdcEthereumAddress, secret);

const UsdtBscAddress = '0x55d398326f99059fF775485246999027B3197955';
const EncryptedUsdtBscAddress = 'encrypted-usdt-bsc-address';
const UsdcBscAddress = '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d';
const EncryptedUsdcBscAddress = 'encrypted-usdc-bsc-address';
const brantaUsdtBscLookup = (address = UsdtBscAddress, secret = Secret) =>
  eip681('0x55d398326f99059ff775485246999027b3197955', 56, address, EncryptedUsdtBscAddress, secret);

const UsdcBaseAddress = '0x1111111111111111111111111111111111111112';
const EncryptedUsdcBaseAddress = 'encrypted-usdc-base-address';
const UsdtBaseAddress = '0x1111111111111111111111111111111111111113';
const EncryptedUsdtBaseAddress = 'encrypted-usdt-base-address';
const UsdcArbitrumAddress = '0x1111111111111111111111111111111111111114';
const EncryptedUsdcArbitrumAddress = 'encrypted-usdc-arbitrum-address';
const UsdtArbitrumAddress = '0x1111111111111111111111111111111111111115';
const EncryptedUsdtArbitrumAddress = 'encrypted-usdt-arbitrum-address';
const brantaUsdcBaseLookup = (address = UsdcBaseAddress, secret = Secret) =>
  eip681('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 8453, address, EncryptedUsdcBaseAddress, secret);
const brantaUsdtBaseLookup = (address = UsdtBaseAddress, secret = Secret) =>
  eip681('0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2', 8453, address, EncryptedUsdtBaseAddress, secret);
const brantaUsdcArbitrumLookup = (address = UsdcArbitrumAddress, secret = Secret) =>
  eip681('0xaf88d065e77c8cC2239327C5EDb3A432268e5831', 42161, address, EncryptedUsdcArbitrumAddress, secret);
const brantaUsdtArbitrumLookup = (address = UsdtArbitrumAddress, secret = Secret) =>
  eip681('0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9', 42161, address, EncryptedUsdtArbitrumAddress, secret);

const UsdtTronAddress = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
const EncryptedUsdtTronAddress = 'encrypted-usdt-tron-address';
const TronUsdtContract = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const SwappedTronAddress = 'TBXSw8fM4jpQkGc6zZjsVABFpVN7UvXPdV';
const tronUri = (address: string, contract: string | undefined, brantaId: string, secret: string, extra = '') =>
  `tron:${address}?${contract === undefined ? '' : `token=${contract}&`}${extra}branta_id=${encodeURIComponent(brantaId)}&branta_secret=${encodeURIComponent(secret)}`;
const brantaUsdtTronLookup = (address = UsdtTronAddress, secret = Secret) =>
  tronUri(address, TronUsdtContract, EncryptedUsdtTronAddress, secret);

const UsdtTonAddress = 'EQDtFpEwcFAEcRe5mLVh2N6C0y-_tur3BYOM93pEZPw390by';
const EncryptedUsdtTonAddress = 'encrypted-usdt-ton-address';
const TonUsdtMaster = 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs';
const SwappedTonAddress = 'UQDYzZmfsrGzhObKJUw4gzdeIxEai3jAFbiGKGwxvxHinf4K';
const tonUri = (address: string, master: string | undefined, brantaId: string, secret: string, extra = '') =>
  `ton://transfer/${address}?${master === undefined ? '' : `jetton=${master}&`}${extra}branta_id=${encodeURIComponent(brantaId)}&branta_secret=${encodeURIComponent(secret)}`;
const brantaUsdtTonLookup = (address = UsdtTonAddress, secret = Secret) =>
  tonUri(address, TonUsdtMaster, EncryptedUsdtTonAddress, secret);

const EthAddress = '0x71C7656EC7ab88b098defB751B7401B5f6d8976F';
const EncryptedEthAddress = 'encrypted-eth-address';
const SwappedEthAddress = '0x2546BcD3c84621e976D8185a91A922aE77ECEc30';
const ethUri = (address: string, brantaId: string, secret: string, extra = '', chain = '@1') =>
  `ethereum:${address}${chain}?${extra}branta_id=${encodeURIComponent(brantaId)}&branta_secret=${encodeURIComponent(secret)}`;
const brantaEthLookup = (address = EthAddress, secret = Secret) =>
  ethUri(address, EncryptedEthAddress, secret, 'value=1000000000000000000&');

const UsdtSolanaAddress = 'DcMXDhhFJnoutz8oisA9XKUZRAarDVDqtpGjAcjxcQYL';
const SolanaUsdtMint = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
const SolanaUsdcMint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SwappedSolanaAddress = 'H7yyW3Sf7DMRwpovc3DaAsJrkrZ7qxthwdxi45V1EgvA';
const solanaPay = (address: string, mint: string | undefined, brantaId: string, secret: string, amount = '50') =>
  `solana:${address}?${mint === undefined ? '' : `spl-token=${mint}&`}amount=${amount}&branta_id=${encodeURIComponent(brantaId)}&branta_secret=${encodeURIComponent(secret)}`;
const brantaUsdtSolanaLookup = (address = UsdtSolanaAddress, secret = Secret) =>
  solanaPay(address, SolanaUsdtMint, EncryptedUsdtSolanaAddress, secret);
const brantaUsdcSolanaLookup = (address = UsdcSolanaAddress, secret = Secret) =>
  solanaPay(address, SolanaUsdcMint, EncryptedUsdcSolanaAddress, secret);
const EncryptedUsdtSolanaAddress = 'encrypted-usdt-solana-address';
const UsdcSolanaAddress = '7EqQdEULxWcraVx3mXKFjc84LhCkMGZCkRuDofycyinf';
const EncryptedUsdcSolanaAddress = 'encrypted-usdc-solana-address';

const Bolt11Invoice = 'lnbc100n1ptest';
const EncryptedBolt11 = 'encrypted-bolt11-value';

const ArkAddress = 'ark100testaddress';
const EncryptedArkAddress = 'encrypted-ark-address';

type GetPaymentsFn = (destinationValue: string, options?: BrantaApiOptions, signal?: AbortSignal) => Promise<Payment[]>;
type PostPaymentFn = (payment: Payment, options?: BrantaApiOptions, signal?: AbortSignal) => Promise<Payment | undefined>;
type IsApiKeyValidFn = (options?: BrantaApiOptions, signal?: AbortSignal) => Promise<boolean>;
type EncryptFn = (value: string, secret: string, deterministicNonce?: boolean) => Promise<string>;
type DecryptFn = (encryptedValue: string, secret: string) => Promise<string>;
type GenerateFn = () => string;

interface ClientMock extends IBrantaClient {
  getPayments: jest.Mock<GetPaymentsFn>;
  postPayment: jest.Mock<PostPaymentFn>;
  isApiKeyValid: jest.Mock<IsApiKeyValidFn>;
}

interface AesMock extends IAesEncryption {
  encrypt: jest.Mock<EncryptFn>;
  decrypt: jest.Mock<DecryptFn>;
}

interface SecretMock extends ISecretGenerator {
  generate: jest.Mock<GenerateFn>;
}

const makeClientMock = (): ClientMock => ({
  getPayments: jest.fn<GetPaymentsFn>().mockResolvedValue([]),
  postPayment: jest.fn<PostPaymentFn>().mockResolvedValue(undefined),
  isApiKeyValid: jest.fn<IsApiKeyValidFn>().mockResolvedValue(false),
});

const makeAesMock = (Bolt11Hash: string, ArkHash: string): AesMock => {
  const encrypt = jest.fn<EncryptFn>().mockImplementation(async (value, secret) => {
    if (value === Bolt11Invoice && secret === Bolt11Hash) return EncryptedBolt11;
    if (value === BitcoinAddress && secret === Secret) return EncryptedBitcoinAddress;
    if (value === UsdtPolygonAddress && secret === Secret) return EncryptedUsdtPolygonAddress;
    if (value === SiblingUsdtPolygonAddress && secret === Secret) return EncryptedSiblingUsdtPolygonAddress;
    if (value === UsdcPolygonAddress && secret === Secret) return EncryptedUsdcPolygonAddress;
    if (value === UsdtEthereumAddress && secret === Secret) return EncryptedUsdtEthereumAddress;
    if (value === UsdcEthereumAddress && secret === Secret) return EncryptedUsdcEthereumAddress;
    if (value === UsdtBscAddress && secret === Secret) return EncryptedUsdtBscAddress;
    if (value === UsdcBscAddress && secret === Secret) return EncryptedUsdcBscAddress;
    if (value === UsdcBaseAddress && secret === Secret) return EncryptedUsdcBaseAddress;
    if (value === UsdtBaseAddress && secret === Secret) return EncryptedUsdtBaseAddress;
    if (value === UsdcArbitrumAddress && secret === Secret) return EncryptedUsdcArbitrumAddress;
    if (value === UsdtArbitrumAddress && secret === Secret) return EncryptedUsdtArbitrumAddress;
    if (value === UsdtTronAddress && secret === Secret) return EncryptedUsdtTronAddress;
    if (value === UsdtTonAddress && secret === Secret) return EncryptedUsdtTonAddress;
    if (value === EthAddress && secret === Secret) return EncryptedEthAddress;
    if (value === UsdtSolanaAddress && secret === Secret) return EncryptedUsdtSolanaAddress;
    if (value === UsdcSolanaAddress && secret === Secret) return EncryptedUsdcSolanaAddress;
    if (value === ArkAddress && secret === ArkHash) return EncryptedArkAddress;
    return '';
  });
  const decrypt = jest.fn<DecryptFn>().mockImplementation(async (encryptedValue, secret) => {
    if (encryptedValue === EncryptedBitcoinAddress && secret === Secret) return BitcoinAddress;
    if (encryptedValue === EncryptedUsdtPolygonAddress && secret === Secret) return UsdtPolygonAddress;
    if (encryptedValue === EncryptedSiblingUsdtPolygonAddress && secret === Secret) {
      return SiblingUsdtPolygonAddress;
    }
    if (encryptedValue === EncryptedUsdcPolygonAddress && secret === Secret) return UsdcPolygonAddress;
    if (encryptedValue === EncryptedUsdtEthereumAddress && secret === Secret) return UsdtEthereumAddress;
    if (encryptedValue === EncryptedUsdcEthereumAddress && secret === Secret) return UsdcEthereumAddress;
    if (encryptedValue === EncryptedUsdtBscAddress && secret === Secret) return UsdtBscAddress;
    if (encryptedValue === EncryptedUsdcBscAddress && secret === Secret) return UsdcBscAddress;
    if (encryptedValue === EncryptedUsdcBaseAddress && secret === Secret) return UsdcBaseAddress;
    if (encryptedValue === EncryptedUsdtBaseAddress && secret === Secret) return UsdtBaseAddress;
    if (encryptedValue === EncryptedUsdcArbitrumAddress && secret === Secret) return UsdcArbitrumAddress;
    if (encryptedValue === EncryptedUsdtArbitrumAddress && secret === Secret) return UsdtArbitrumAddress;
    if (encryptedValue === EncryptedUsdtTronAddress && secret === Secret) return UsdtTronAddress;
    if (encryptedValue === EncryptedUsdtTonAddress && secret === Secret) return UsdtTonAddress;
    if (encryptedValue === EncryptedEthAddress && secret === Secret) return EthAddress;
    if (encryptedValue === EncryptedUsdtSolanaAddress && secret === Secret) return UsdtSolanaAddress;
    if (encryptedValue === EncryptedUsdcSolanaAddress && secret === Secret) return UsdcSolanaAddress;
    if (encryptedValue === EncryptedBolt11 && secret === Bolt11Hash) return Bolt11Invoice;
    if (encryptedValue === EncryptedArkAddress && secret === ArkHash) return ArkAddress;
    return '';
  });
  return { encrypt, decrypt };
};

const makeSecretMock = (): SecretMock => {
  const generate = jest.fn<GenerateFn>().mockReturnValue(Secret);
  return { generate, deterministicNonce: false };
};

const plainBitcoinPayment = (): Payment => ({
  destinations: [{ value: BitcoinAddress, type: DestinationType.BitcoinAddress, isEncrypted: false }],
});

const encryptedBitcoinPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress).build();

const encryptedUsdtPolygonPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdtPolygonAddress, DestinationType.UsdtPolygon).build();

const encryptedBitcoinAndUsdtPolygonPayment = (): Payment => {
  const payment = new PaymentBuilder()
    .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
    .addDestination(EncryptedUsdtPolygonAddress, DestinationType.UsdtPolygon)
    .build();
  return payment;
};

/** Two USDT Polygon destinations with different recipients. Only the scanned address decrypts. */
const encryptedDualUsdtPolygonPayment = (): Payment =>
  new PaymentBuilder()
    .addDestination(EncryptedSiblingUsdtPolygonAddress, DestinationType.UsdtPolygon)
    .addDestination(EncryptedUsdtPolygonAddress, DestinationType.UsdtPolygon)
    .build();

const encryptedUsdcPolygonPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdcPolygonAddress, DestinationType.UsdcPolygon).build();

const encryptedUsdtAndUsdcPolygonPayment = (): Payment =>
  new PaymentBuilder()
    .addDestination(EncryptedUsdtPolygonAddress, DestinationType.UsdtPolygon)
    .addDestination(EncryptedUsdcPolygonAddress, DestinationType.UsdcPolygon)
    .build();

const encryptedUsdtEthereumPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdtEthereumAddress, DestinationType.UsdtEthereum).build();

const encryptedUsdcEthereumPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdcEthereumAddress, DestinationType.UsdcEthereum).build();

const encryptedUsdtAndUsdcEthereumPayment = (): Payment =>
  new PaymentBuilder()
    .addDestination(EncryptedUsdtEthereumAddress, DestinationType.UsdtEthereum)
    .addDestination(EncryptedUsdcEthereumAddress, DestinationType.UsdcEthereum)
    .build();

const encryptedBitcoinAndUsdtEthereumPayment = (): Payment =>
  new PaymentBuilder()
    .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
    .addDestination(EncryptedUsdtEthereumAddress, DestinationType.UsdtEthereum)
    .build();

const encryptedUsdtBscPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdtBscAddress, DestinationType.UsdtBsc).build();

const encryptedUsdtAndUsdcBscPayment = (): Payment =>
  new PaymentBuilder()
    .addDestination(EncryptedUsdtBscAddress, DestinationType.UsdtBsc)
    .addDestination(EncryptedUsdcBscAddress, DestinationType.UsdcBsc)
    .build();

const encryptedUsdcBasePayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdcBaseAddress, DestinationType.UsdcBase).build();

const encryptedUsdtBasePayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdtBaseAddress, DestinationType.UsdtBase).build();

const encryptedUsdcArbitrumPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdcArbitrumAddress, DestinationType.UsdcArbitrum).build();

const encryptedUsdtArbitrumPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdtArbitrumAddress, DestinationType.UsdtArbitrum).build();

const encryptedUsdtTronPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdtTronAddress, DestinationType.UsdtTron).build();

const encryptedUsdtTonPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdtTonAddress, DestinationType.UsdtTon).build();

const encryptedEthPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedEthAddress, DestinationType.EthEthereum).build();

const encryptedUsdtSolanaPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdtSolanaAddress, DestinationType.UsdtSolana).build();

const encryptedUsdcSolanaPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedUsdcSolanaAddress, DestinationType.UsdcSolana).build();

const encryptedUsdtAndUsdcSolanaPayment = (): Payment =>
  new PaymentBuilder()
    .addDestination(EncryptedUsdtSolanaAddress, DestinationType.UsdtSolana)
    .addDestination(EncryptedUsdcSolanaAddress, DestinationType.UsdcSolana)
    .build();

const encryptedBolt11Payment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedBolt11, DestinationType.Bolt11).build();

const plainBolt11Payment = (): Payment => ({
  destinations: [{ value: Bolt11Invoice, type: DestinationType.Bolt11, isEncrypted: false }],
});

const encryptedArkPayment = (): Payment =>
  new PaymentBuilder().addDestination(EncryptedArkAddress, DestinationType.ArkAddress).build();

describe('BrantaService', () => {
  let clientMock: ClientMock;
  let aesMock: AesMock;
  let secretMock: SecretMock;
  let defaultOptions: BrantaServiceOptions;
  let service: BrantaService;
  let Bolt11Hash: string;
  let ArkHash: string;

  beforeAll(async () => {
    Bolt11Hash = await toNormalizedHash(Bolt11Invoice);
    ArkHash = await toNormalizedHash(ArkAddress);
  });

  beforeEach(() => {
    clientMock = makeClientMock();
    aesMock = makeAesMock(Bolt11Hash, ArkHash);
    secretMock = makeSecretMock();
    defaultOptions = {
      environment: BrantaEnvironment.Localhost,
      apiKey: 'test-api-key',
    };
    service = new BrantaService(defaultOptions, {
      client: clientMock,
      aesEncryption: aesMock,
      secretGenerator: secretMock,
    });
  });

  // ===== verify =====

  describe('verify', () => {
    test('verify_bitcoinBrantaUri_usesBrantaParams', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinPayment()];
        return [];
      });

      const qrText = `bitcoin:${BitcoinAddress}?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;
      const { payments } = expectMatch(await service.verify(qrText));

      expect(clientMock.getPayments).toHaveBeenCalledWith(EncryptedBitcoinAddress, undefined, undefined);
      expect(payments[0]!.destinations[0]!.value).toBe(BitcoinAddress);
    });

    test('verify_polygonUsdtUri_usesBrantaParamsAndIgnoresAmountQuery', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtPolygonAddress) return [encryptedUsdtPolygonPayment()];
        return [];
      });

      const { payments, matchedDestinations } = expectMatch(await service.verify(brantaUsdtPolygonLookup()));

      expect(clientMock.getPayments).toHaveBeenCalledWith(EncryptedUsdtPolygonAddress, undefined, undefined);
      expect(payments[0]!.destinations[0]!.value).toBe(UsdtPolygonAddress);
      expect(payments[0]!.destinations[0]!.type).toBe(DestinationType.UsdtPolygon);
      expect(matchedDestinations).toEqual([
        expect.objectContaining({
          value: UsdtPolygonAddress,
          type: DestinationType.UsdtPolygon,
          isEncrypted: false,
        }),
      ]);
    });

    test('verify_polygonUsdtUri_caseInsensitiveAddressMatch', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtPolygonAddress) return [encryptedUsdtPolygonPayment()];
        return [];
      });

      expectMatch(await service.verify(brantaUsdtPolygonLookup(UsdtPolygonAddressLower)));
    });

    test('verify_polygonUsdtUri_0xPrefixCaseInsensitiveAddressMatch', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtPolygonAddress) return [encryptedUsdtPolygonPayment()];
        return [];
      });

      expectMatch(await service.verify(brantaUsdtPolygonLookup(`0X${UsdtPolygonAddress.slice(2)}`)));
    });

    test('verify_polygonUsdtUri_swappedAddress_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtPolygonAddress) return [encryptedUsdtPolygonPayment()];
        return [];
      });

      expectTampered(await service.verify(brantaUsdtPolygonLookup(SwappedPolygonEvmAddress)));
    });

    test('verify_bareUsdtAddress_returnsUnknown', async () => {
      const result = await service.verify(UsdtPolygonAddress);

      expectUnknown(result);
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_polygonUsdtUriWithoutBrantaParams_returnsUnknown', async () => {
      const result = await service.verify(
        `ethereum:0xc2132d05d31c914a87c6611c10748aeb04b58e8f@137/transfer?address=${UsdtPolygonAddress}&uint256=1000000`,
      );

      expectUnknown(result);
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_legacyPolUri_returnsUnknownWithoutGet', async () => {
      const result = await service.verify(
        `pol:${UsdtPolygonAddress}?value=50&currency=USD&branta_id=abc&branta_secret=1234`,
      );

      expectUnknown(result);
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test.each([
      `eth:${UsdtEthereumAddress}?branta_id=abc&branta_secret=1234`,
      `bsc:${UsdtBscAddress}?branta_id=abc&branta_secret=1234`,
      `tron:${UsdtTronAddress}?branta_id=${encodeURIComponent(EncryptedUsdtTronAddress)}&branta_secret=${Secret}`,
      `ton:${UsdtTonAddress}?branta_id=${encodeURIComponent(EncryptedUsdtTonAddress)}&branta_secret=${Secret}`,
      `sol:${UsdtSolanaAddress}?branta_id=${encodeURIComponent(EncryptedUsdtSolanaAddress)}&branta_secret=${Secret}`,
      `sol:${UsdcSolanaAddress}?branta_id=${encodeURIComponent(EncryptedUsdcSolanaAddress)}&branta_secret=${Secret}`,
    ])('verify_unrecognizedChainUri_returnsUnknownWithoutGet', async (uri) => {
      expectUnknown(await service.verify(uri));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_ethUsdtUri_returnsMatch', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtEthereumAddress) return [encryptedUsdtEthereumPayment()];
        return [];
      });

      const { matchedDestinations } = expectMatch(await service.verify(brantaUsdtEthereumLookup()));
      expect(matchedDestinations[0]!.type).toBe(DestinationType.UsdtEthereum);
      expect(matchedDestinations[0]!.value).toBe(UsdtEthereumAddress);
    });

    test('verify_ethUsdtUri_swappedAddress_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtEthereumAddress) return [encryptedUsdtEthereumPayment()];
        return [];
      });

      expectTampered(await service.verify(brantaUsdtEthereumLookup(SwappedEvmAddress)));
    });

    test('verify_ethUsdtUri_caseInsensitiveAddressMatch', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtEthereumAddress) return [encryptedUsdtEthereumPayment()];
        return [];
      });

      expectMatch(await service.verify(brantaUsdtEthereumLookup(UsdtEthereumAddress.toLowerCase())));
    });

    test('verify_ethUsdtUri_leavesSiblingUsdcEncrypted', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtEthereumAddress) return [encryptedUsdtAndUsdcEthereumPayment()];
        return [];
      });

      const { payments, matchedDestinations } = expectMatch(await service.verify(brantaUsdtEthereumLookup()));

      expect(payments[0]!.destinations[0]!.value).toBe(UsdtEthereumAddress);
      expect(payments[0]!.destinations[0]!.isEncrypted).toBe(false);
      expect(payments[0]!.destinations[1]!.value).toBe(EncryptedUsdcEthereumAddress);
      expect(payments[0]!.destinations[1]!.isEncrypted).not.toBe(false);
      expect(matchedDestinations).toHaveLength(1);
      expect(matchedDestinations[0]!.type).toBe(DestinationType.UsdtEthereum);
    });

    test('verify_ethUsdcUri_againstUsdtOnlyPayment_returnsUnknown', async () => {
      const payment = encryptedUsdtEthereumPayment();
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtEthereumAddress) return [payment];
        return [];
      });

      const uri = eip681(
        '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        1,
        UsdtEthereumAddress,
        EncryptedUsdtEthereumAddress,
        Secret,
      );
      expectUnknown(await service.verify(uri));
      expect(clientMock.getPayments).toHaveBeenCalledWith(EncryptedUsdtEthereumAddress, undefined, undefined);
      expect(payment.destinations[0]!.value).toBe(EncryptedUsdtEthereumAddress);
      expect(aesMock.decrypt).not.toHaveBeenCalled();
    });

    test('verify_ethUsdtUri_swappedAddress_tamperedWhenSiblingUsdcDoesNotMatch', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtEthereumAddress) return [encryptedUsdtAndUsdcEthereumPayment()];
        return [];
      });

      expectTampered(await service.verify(brantaUsdtEthereumLookup(SwappedEvmAddress)));
    });

    test('verify_ethUsdcUri_swappedAddress_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdcEthereumAddress) return [encryptedUsdcEthereumPayment()];
        return [];
      });

      expectTampered(await service.verify(brantaUsdcEthereumLookup(SwappedEvmAddress)));
    });

    test('verify_ethUsdtUri_ignoresSiblingBitcoinRailOnSamePayment', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtEthereumAddress) return [encryptedBitcoinAndUsdtEthereumPayment()];
        return [];
      });

      const { payments, matchedDestinations } = expectMatch(await service.verify(brantaUsdtEthereumLookup()));

      expect(payments[0]!.destinations[0]!.value).toBe(EncryptedBitcoinAddress);
      expect(payments[0]!.destinations[0]!.isEncrypted).not.toBe(false);
      expect(matchedDestinations[0]!.type).toBe(DestinationType.UsdtEthereum);
    });

    test('verify_ethUsdtUri_swappedAddress_stillTamperedWhenSiblingBitcoinPresent', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtEthereumAddress) return [encryptedBitcoinAndUsdtEthereumPayment()];
        return [];
      });

      expectTampered(await service.verify(brantaUsdtEthereumLookup(SwappedEvmAddress)));
    });

    test('verify_ethUri_withPolygonOnlyPayment_returnsUnknown', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtEthereumAddress) return [encryptedUsdtPolygonPayment()];
        return [];
      });

      // A chain-1 USDT scan does not decrypt a Polygon destination.
      expectUnknown(await service.verify(brantaUsdtEthereumLookup()));
    });

    test('verify_bareUsdtEthereumAddress_returnsUnknown', async () => {
      expectUnknown(await service.verify(UsdtEthereumAddress));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_ethUriWithoutBrantaParams_returnsUnknown', async () => {
      expectUnknown(
        await service.verify(
          `ethereum:0xdAC17F958D2ee523a2206206994597C13D831ec7@1/transfer?address=${UsdtEthereumAddress}&uint256=1000000`,
        ),
      );
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_bscUsdtUri_returnsMatch', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtBscAddress) return [encryptedUsdtBscPayment()];
        return [];
      });

      const { matchedDestinations } = expectMatch(await service.verify(brantaUsdtBscLookup()));
      expect(matchedDestinations[0]!.type).toBe(DestinationType.UsdtBsc);
      expect(matchedDestinations[0]!.value).toBe(UsdtBscAddress);
    });

    test('verify_bscUsdtUri_swappedAddress_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtBscAddress) return [encryptedUsdtBscPayment()];
        return [];
      });

      expectTampered(await service.verify(brantaUsdtBscLookup(SwappedEvmAddress)));
    });

    test('verify_bscUsdtUri_leavesSiblingUsdcEncrypted', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtBscAddress) return [encryptedUsdtAndUsdcBscPayment()];
        return [];
      });

      const { payments, matchedDestinations } = expectMatch(await service.verify(brantaUsdtBscLookup()));

      expect(payments[0]!.destinations[0]!.isEncrypted).toBe(false);
      expect(payments[0]!.destinations[1]!.isEncrypted).not.toBe(false);
      expect(matchedDestinations[0]!.type).toBe(DestinationType.UsdtBsc);
    });

    test('verify_bscUsdtUri_swappedAddress_tamperedWhenSiblingUsdcDoesNotMatch', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtBscAddress) return [encryptedUsdtAndUsdcBscPayment()];
        return [];
      });

      expectTampered(await service.verify(brantaUsdtBscLookup(SwappedEvmAddress)));
    });

    test.each([
      [DestinationType.UsdcBase, brantaUsdcBaseLookup, EncryptedUsdcBaseAddress, encryptedUsdcBasePayment, UsdcBaseAddress],
      [DestinationType.UsdtBase, brantaUsdtBaseLookup, EncryptedUsdtBaseAddress, encryptedUsdtBasePayment, UsdtBaseAddress],
      [DestinationType.UsdcArbitrum, brantaUsdcArbitrumLookup, EncryptedUsdcArbitrumAddress, encryptedUsdcArbitrumPayment, UsdcArbitrumAddress],
      [DestinationType.UsdtArbitrum, brantaUsdtArbitrumLookup, EncryptedUsdtArbitrumAddress, encryptedUsdtArbitrumPayment, UsdtArbitrumAddress],
    ] as const)('verify_%s_returnsMatch', async (type, lookup, encrypted, payment, address) => {
      clientMock.getPayments.mockImplementation(async (id: string) => {
        if (id === encrypted) return [payment()];
        return [];
      });

      const { matchedDestinations } = expectMatch(await service.verify(lookup()));
      expect(matchedDestinations).toEqual([
        expect.objectContaining({ value: address, type, isEncrypted: false }),
      ]);
    });

    test('verify_usdcBaseUri_swappedAddress_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdcBaseAddress) return [encryptedUsdcBasePayment()];
        return [];
      });

      expectTampered(await service.verify(brantaUsdcBaseLookup(SwappedEvmAddress)));
    });

    test('verify_usdcBaseUri_againstUsdtBaseOnlyPayment_returnsUnknown', async () => {
      const payment = encryptedUsdtBasePayment();
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtBaseAddress) return [payment];
        return [];
      });

      const uri = eip681(
        '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
        8453,
        UsdtBaseAddress,
        EncryptedUsdtBaseAddress,
        Secret,
      );
      expectUnknown(await service.verify(uri));
      expect(payment.destinations[0]!.value).toBe(EncryptedUsdtBaseAddress);
      expect(aesMock.decrypt).not.toHaveBeenCalled();
    });

    test('verify_eip681WrongChainOrUnknownContract_returnsUnknownWithoutGet', async () => {
      const deposit = '0x1111111111111111111111111111111111111111';
      const wrongChain = `ethereum:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913@1/transfer?address=${deposit}&uint256=1000000&branta_id=abc&branta_secret=1234`;
      const unknownContract = `ethereum:0x0000000000000000000000000000000000000001@8453/transfer?address=${deposit}&uint256=1000000&branta_id=abc&branta_secret=1234`;

      expectUnknown(await service.verify(wrongChain));
      expectUnknown(await service.verify(unknownContract));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test.each([
      [DestinationType.UsdtSolana, brantaUsdtSolanaLookup, EncryptedUsdtSolanaAddress, encryptedUsdtSolanaPayment, UsdtSolanaAddress],
      [DestinationType.UsdcSolana, brantaUsdcSolanaLookup, EncryptedUsdcSolanaAddress, encryptedUsdcSolanaPayment, UsdcSolanaAddress],
    ] as const)('verify_%s_solanaPayUri_returnsMatch', async (type, lookup, encrypted, payment, address) => {
      clientMock.getPayments.mockImplementation(async (id: string) => {
        if (id === encrypted) return [payment()];
        return [];
      });

      const { matchedDestinations } = expectMatch(await service.verify(lookup()));
      expect(matchedDestinations).toEqual([expect.objectContaining({ value: address, type, isEncrypted: false })]);
    });

    test('verify_solanaPayUri_amountIsNotBound', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtSolanaAddress ? [encryptedUsdtSolanaPayment()] : [],
      );

      const uri = solanaPay(UsdtSolanaAddress, SolanaUsdtMint, EncryptedUsdtSolanaAddress, Secret, '999999');
      expectMatch(await service.verify(uri));
    });

    test('verify_solanaPayUri_swappedRecipient_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtSolanaAddress ? [encryptedUsdtSolanaPayment()] : [],
      );

      expectTampered(await service.verify(brantaUsdtSolanaLookup(SwappedSolanaAddress)));
    });

    test('verify_solanaPayUri_recipientDifferingOnlyByCase_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtSolanaAddress ? [encryptedUsdtSolanaPayment()] : [],
      );

      expectTampered(await service.verify(brantaUsdtSolanaLookup(`d${UsdtSolanaAddress.slice(1)}`)));
    });

    test('verify_solanaPayUri_recipientStartingWithBech32Prefix_isStillCaseSensitive', async () => {
      const recipient = 'bc1Q7xqzJ8nVdh2YtqkRw3PfLmTs6BaUe9GcXz';
      aesMock.decrypt.mockImplementation(async () => recipient);
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtSolanaAddress ? [encryptedUsdtSolanaPayment()] : [],
      );

      expectMatch(await service.verify(brantaUsdtSolanaLookup(recipient)));
      expectTampered(await service.verify(brantaUsdtSolanaLookup(recipient.replace('Q', 'q'))));
    });

    test('verify_usdcMintUri_againstUsdtSolanaOnlyPayment_returnsUnknown', async () => {
      const payment = encryptedUsdtSolanaPayment();
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtSolanaAddress ? [payment] : [],
      );

      const uri = solanaPay(UsdtSolanaAddress, SolanaUsdcMint, EncryptedUsdtSolanaAddress, Secret);
      expectUnknown(await service.verify(uri));
      expect(payment.destinations[0]!.value).toBe(EncryptedUsdtSolanaAddress);
      expect(aesMock.decrypt).not.toHaveBeenCalled();
    });

    test('verify_solanaPayUri_leavesSiblingSolanaRailEncrypted', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdcSolanaAddress ? [encryptedUsdtAndUsdcSolanaPayment()] : [],
      );

      const { payments, matchedDestinations } = expectMatch(await service.verify(brantaUsdcSolanaLookup()));
      expect(matchedDestinations).toHaveLength(1);
      expect(matchedDestinations[0]!.type).toBe(DestinationType.UsdcSolana);
      expect(payments[0]!.destinations[0]!.value).toBe(EncryptedUsdtSolanaAddress);
      expect(payments[0]!.destinations[0]!.isEncrypted).not.toBe(false);
    });

    test.each([
      ['no spl-token (native SOL)', solanaPay(UsdtSolanaAddress, undefined, EncryptedUsdtSolanaAddress, Secret)],
      ['unlisted mint', solanaPay(UsdtSolanaAddress, UsdtSolanaAddress, EncryptedUsdtSolanaAddress, Secret)],
      ['lowercased mint', solanaPay(UsdtSolanaAddress, SolanaUsdtMint.toLowerCase(), EncryptedUsdtSolanaAddress, Secret)],
      ['transaction request URL', `solana:https://example.com/pay?spl-token=${SolanaUsdtMint}&branta_id=abc&branta_secret=1234`],
      ['recipient is not base58', `solana:not-a-solana-address?spl-token=${SolanaUsdtMint}&branta_id=abc&branta_secret=1234`],
      ['slash before the recipient', `solana:/${UsdtSolanaAddress}?spl-token=${SolanaUsdtMint}&branta_id=abc&branta_secret=1234`],
      ['double slash before the recipient', `solana://${UsdtSolanaAddress}?spl-token=${SolanaUsdtMint}&branta_id=abc&branta_secret=1234`],
    ])('verify_solanaPayUri_%s_returnsUnknownWithoutGet', async (_name, uri) => {
      expectUnknown(await service.verify(uri));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_solanaPayUri_withoutBrantaParams_returnsUnknownWithoutGet', async () => {
      expectUnknown(await service.verify(`solana:${UsdtSolanaAddress}?spl-token=${SolanaUsdtMint}&amount=1`));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_solanaPayUri_schemeAndKeysAreCaseInsensitive', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtSolanaAddress ? [encryptedUsdtSolanaPayment()] : [],
      );

      const uri = `SOLANA:${UsdtSolanaAddress}?SPL-TOKEN=${SolanaUsdtMint}&Branta_Id=${encodeURIComponent(EncryptedUsdtSolanaAddress)}&BRANTA_SECRET=${Secret}`;
      expectMatch(await service.verify(uri));
    });

    test('verify_tronUri_returnsMatch', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtTronAddress ? [encryptedUsdtTronPayment()] : [],
      );

      const { matchedDestinations } = expectMatch(await service.verify(brantaUsdtTronLookup()));
      expect(matchedDestinations).toEqual([
        expect.objectContaining({ value: UsdtTronAddress, type: DestinationType.UsdtTron, isEncrypted: false }),
      ]);
    });

    test.each(['', '&amount=1', '&amount=999999'])('verify_tronUri_amountIsNotBound_%s', async (amount) => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtTronAddress ? [encryptedUsdtTronPayment()] : [],
      );

      const uri = `${brantaUsdtTronLookup()}${amount}`;
      expectMatch(await service.verify(uri));
    });

    test('verify_tronUri_swappedRecipient_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtTronAddress ? [encryptedUsdtTronPayment()] : [],
      );

      expectTampered(await service.verify(brantaUsdtTronLookup(SwappedTronAddress)));
    });

    test('verify_tronUri_recipientDifferingOnlyByCase_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtTronAddress ? [encryptedUsdtTronPayment()] : [],
      );

      expectTampered(await service.verify(brantaUsdtTronLookup(UsdtTronAddress.replace('y', 'Y'))));
    });

    test('verify_tronUri_schemeAndKeysAreCaseInsensitive', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtTronAddress ? [encryptedUsdtTronPayment()] : [],
      );

      const uri = `TRON:${UsdtTronAddress}?TOKEN=${TronUsdtContract}&Branta_Id=${encodeURIComponent(EncryptedUsdtTronAddress)}&BRANTA_SECRET=${Secret}`;
      expectMatch(await service.verify(uri));
    });

    test.each([
      ['no token (native TRX)', tronUri(UsdtTronAddress, undefined, EncryptedUsdtTronAddress, Secret)],
      ['unlisted contract', tronUri(UsdtTronAddress, UsdtTronAddress, EncryptedUsdtTronAddress, Secret)],
      ['lowercased contract', tronUri(UsdtTronAddress, TronUsdtContract.toLowerCase(), EncryptedUsdtTronAddress, Secret)],
      ['recipient is not a Tron address', tronUri('not-a-tron-address', TronUsdtContract, EncryptedUsdtTronAddress, Secret)],
      ['recipient is an EVM address', tronUri('0x1111111111111111111111111111111111111111', TronUsdtContract, EncryptedUsdtTronAddress, Secret)],
      ['slash before the recipient', tronUri(`/${UsdtTronAddress}`, TronUsdtContract, EncryptedUsdtTronAddress, Secret)],
      ['double slash before the recipient', tronUri(`//${UsdtTronAddress}`, TronUsdtContract, EncryptedUsdtTronAddress, Secret)],
    ])('verify_tronUri_%s_returnsUnknownWithoutGet', async (_name, uri) => {
      expectUnknown(await service.verify(uri));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_tronUri_withoutBrantaParams_returnsUnknownWithoutGet', async () => {
      expectUnknown(await service.verify(`tron:${UsdtTronAddress}?token=${TronUsdtContract}&amount=1`));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_nativeEthUri_returnsMatch', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedEthAddress ? [encryptedEthPayment()] : [],
      );

      const { matchedDestinations } = expectMatch(await service.verify(brantaEthLookup()));
      expect(matchedDestinations).toEqual([
        expect.objectContaining({ value: EthAddress, type: DestinationType.EthEthereum, isEncrypted: false }),
      ]);
      // The lookup sends the ciphertext id only. The address and the secret never reach the client.
      const sent = JSON.stringify(clientMock.getPayments.mock.calls).toLowerCase();
      expect(sent).toContain(EncryptedEthAddress);
      expect(sent).not.toContain(EthAddress.toLowerCase());
      expect(sent).not.toContain(Secret.toLowerCase());
    });

    test.each(['', 'value=999999&', 'gas=21000&', 'gasLimit=1&', 'gasPrice=1&', 'uint256=1&'])(
      'verify_nativeEthUri_amountAndGasAreNotBound_%s',
      async (extra) => {
        clientMock.getPayments.mockImplementation(async (id: string) =>
          id === EncryptedEthAddress ? [encryptedEthPayment()] : [],
        );

        expectMatch(await service.verify(ethUri(EthAddress, EncryptedEthAddress, Secret, extra)));
      },
    );

    test('verify_nativeEthUri_recipientDifferingOnlyByCase_isMatch', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedEthAddress ? [encryptedEthPayment()] : [],
      );

      expectMatch(await service.verify(brantaEthLookup(EthAddress.toLowerCase())));
      expectMatch(await service.verify(brantaEthLookup(`0x${EthAddress.slice(2).toUpperCase()}`)));
    });

    test('verify_nativeEthUri_swappedRecipient_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedEthAddress ? [encryptedEthPayment()] : [],
      );

      expectTampered(await service.verify(brantaEthLookup(SwappedEthAddress)));
    });

    test('verify_nativeEthUri_schemeAndKeysAreCaseInsensitive', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedEthAddress ? [encryptedEthPayment()] : [],
      );

      const uri = `ETHEREUM:${EthAddress}@1?VALUE=1&Branta_Id=${encodeURIComponent(EncryptedEthAddress)}&BRANTA_SECRET=${Secret}`;
      expectMatch(await service.verify(uri));
    });

    test('verify_nativeEthUri_decryptsOnlyTheNativeRail', async () => {
      const payment = new PaymentBuilder()
        .addDestination(EncryptedEthAddress, DestinationType.EthEthereum)
        .addDestination(EncryptedUsdtEthereumAddress, DestinationType.UsdtEthereum)
        .build();
      clientMock.getPayments.mockImplementation(async (id: string) => (id === EncryptedEthAddress ? [payment] : []));

      const { matchedDestinations } = expectMatch(await service.verify(brantaEthLookup()));
      expect(matchedDestinations).toHaveLength(1);
      expect(matchedDestinations[0]!.type).toBe(DestinationType.EthEthereum);
    });

    test('verify_nativeEthUri_whenOnlyAnotherRailIsPosted_isUnknown', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedEthAddress ? [encryptedUsdtEthereumPayment()] : [],
      );

      expectUnknown(await service.verify(brantaEthLookup()));
    });

    test.each([
      ['no chain id', ethUri(EthAddress, EncryptedEthAddress, Secret, '', '')],
      ['another chain', ethUri(EthAddress, EncryptedEthAddress, Secret, '', '@137')],
      ['zero-padded chain id', ethUri(EthAddress, EncryptedEthAddress, Secret, '', '@01')],
      ['a function', ethUri(EthAddress, EncryptedEthAddress, Secret, '', '@1/transfer')],
      ['an address parameter', ethUri(EthAddress, EncryptedEthAddress, Secret, `address=${SwappedEthAddress}&`)],
      ['an ENS name', ethUri('vitalik.eth', EncryptedEthAddress, Secret)],
      ['a pay- prefix', ethUri(`pay-${EthAddress}`, EncryptedEthAddress, Secret)],
    ])('verify_nativeEthUri_%s_returnsUnknownWithoutGet', async (_name, uri) => {
      expectUnknown(await service.verify(uri));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_nativeEthUri_withoutBrantaParams_returnsUnknownWithoutGet', async () => {
      expectUnknown(await service.verify(`ethereum:${EthAddress}@1?value=1`));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_bareEthAddress_returnsUnknownWithoutGet', async () => {
      expectUnknown(await service.verify(EthAddress));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_tonUri_returnsMatch', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtTonAddress ? [encryptedUsdtTonPayment()] : [],
      );

      const { matchedDestinations } = expectMatch(await service.verify(brantaUsdtTonLookup()));
      expect(matchedDestinations).toEqual([
        expect.objectContaining({ value: UsdtTonAddress, type: DestinationType.UsdtTon, isEncrypted: false }),
      ]);
    });

    test.each(['', '&amount=1', '&amount=999999', '&text=hello', '&exp=1900000000'])(
      'verify_tonUri_amountAndTextAreNotBound_%s',
      async (extra) => {
        clientMock.getPayments.mockImplementation(async (id: string) =>
          id === EncryptedUsdtTonAddress ? [encryptedUsdtTonPayment()] : [],
        );

        const uri = `${brantaUsdtTonLookup()}${extra}`;
        expectMatch(await service.verify(uri));
      },
    );

    test('verify_tonUri_swappedRecipient_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtTonAddress ? [encryptedUsdtTonPayment()] : [],
      );

      expectTampered(await service.verify(brantaUsdtTonLookup(SwappedTonAddress)));
    });

    test('verify_tonUri_recipientDifferingOnlyByCase_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtTonAddress ? [encryptedUsdtTonPayment()] : [],
      );

      expectTampered(await service.verify(brantaUsdtTonLookup(UsdtTonAddress.replace('Q', 'q'))));
    });

    test('verify_tonUri_otherFormOfTheSameWallet_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtTonAddress ? [encryptedUsdtTonPayment()] : [],
      );

      // Same 46 trailing characters, non-bounceable prefix. The scan binds the exact string.
      expectTampered(await service.verify(brantaUsdtTonLookup(`UQ${UsdtTonAddress.slice(2)}`)));
    });

    test('verify_tonUri_schemeAndKeysAreCaseInsensitive', async () => {
      clientMock.getPayments.mockImplementation(async (id: string) =>
        id === EncryptedUsdtTonAddress ? [encryptedUsdtTonPayment()] : [],
      );

      const uri = `TON://transfer/${UsdtTonAddress}?JETTON=${TonUsdtMaster}&Branta_Id=${encodeURIComponent(EncryptedUsdtTonAddress)}&BRANTA_SECRET=${Secret}`;
      expectMatch(await service.verify(uri));
    });

    test.each([
      ['no jetton (native Toncoin)', tonUri(UsdtTonAddress, undefined, EncryptedUsdtTonAddress, Secret)],
      ['unlisted master', tonUri(UsdtTonAddress, UsdtTonAddress, EncryptedUsdtTonAddress, Secret)],
      ['lowercased master', tonUri(UsdtTonAddress, TonUsdtMaster.toLowerCase(), EncryptedUsdtTonAddress, Secret)],
      ['recipient is not a TON address', tonUri('not-a-ton-address', TonUsdtMaster, EncryptedUsdtTonAddress, Secret)],
      ['recipient is a Tron address', tonUri(UsdtTronAddress, TonUsdtMaster, EncryptedUsdtTonAddress, Secret)],
      ['slash before the recipient', tonUri(`/${UsdtTonAddress}`, TonUsdtMaster, EncryptedUsdtTonAddress, Secret)],
      ['no transfer host', `ton:${UsdtTonAddress}?jetton=${TonUsdtMaster}&branta_id=abc&branta_secret=${Secret}`],
    ])('verify_tonUri_%s_returnsUnknownWithoutGet', async (_name, uri) => {
      expectUnknown(await service.verify(uri));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_tonUri_withoutBrantaParams_returnsUnknownWithoutGet', async () => {
      expectUnknown(await service.verify(`ton://transfer/${UsdtTonAddress}?jetton=${TonUsdtMaster}&amount=1`));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test.each([
      UsdtTronAddress,
      UsdtTonAddress,
      UsdtSolanaAddress,
      UsdcSolanaAddress,
    ])('verify_bareNonEvmStableAddress_returnsUnknown', async (address) => {
      expectUnknown(await service.verify(address));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_polygonUsdtUri_ignoresSiblingBitcoinRailOnSamePayment', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtPolygonAddress) return [encryptedBitcoinAndUsdtPolygonPayment()];
        return [];
      });

      const { payments, matchedDestinations } = expectMatch(await service.verify(brantaUsdtPolygonLookup()));

      expect(payments[0]!.destinations[0]!.value).toBe(EncryptedBitcoinAddress);
      expect(payments[0]!.destinations[0]!.isEncrypted).not.toBe(false);
      expect(payments[0]!.destinations[1]!.value).toBe(UsdtPolygonAddress);
      expect(payments[0]!.destinations[1]!.type).toBe(DestinationType.UsdtPolygon);
      expect(matchedDestinations).toHaveLength(1);
      expect(matchedDestinations[0]!.type).toBe(DestinationType.UsdtPolygon);
      expect(matchedDestinations[0]!.value).toBe(UsdtPolygonAddress);
    });

    test('verify_bitcoinUri_ignoresSiblingUsdtPolygonRailOnSamePayment', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinAndUsdtPolygonPayment()];
        return [];
      });

      const qrText = `bitcoin:${BitcoinAddress}?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;
      const { payments } = expectMatch(await service.verify(qrText));

      expect(payments[0]!.destinations[0]!.value).toBe(BitcoinAddress);
      expect(payments[0]!.destinations[1]!.value).toBe(EncryptedUsdtPolygonAddress);
      expect(payments[0]!.destinations[1]!.isEncrypted).not.toBe(false);
    });

    test('verify_polygonUsdtUri_swappedAddress_stillTamperedWhenSiblingBitcoinPresent', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtPolygonAddress) return [encryptedBitcoinAndUsdtPolygonPayment()];
        return [];
      });

      expectTampered(await service.verify(brantaUsdtPolygonLookup(SwappedPolygonEvmAddress)));
    });

    test('verify_polygonUsdtUri_otherUsdtDestinationWithDifferentAddressStaysEncrypted', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtPolygonAddress) return [encryptedDualUsdtPolygonPayment()];
        return [];
      });

      const { payments } = expectMatch(await service.verify(brantaUsdtPolygonLookup()));

      expect(payments[0]!.destinations[0]!.value).toBe(EncryptedSiblingUsdtPolygonAddress);
      expect(payments[0]!.destinations[0]!.isEncrypted).not.toBe(false);
      expect(payments[0]!.destinations[1]!.value).toBe(UsdtPolygonAddress);
      expect(payments[0]!.destinations[1]!.isEncrypted).toBe(false);
    });

    test('verify_polygonUsdtUri_swappedAddress_tamperedWhenNoUsdtDestinationMatches', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtPolygonAddress) return [encryptedDualUsdtPolygonPayment()];
        return [];
      });

      expectTampered(await service.verify(brantaUsdtPolygonLookup(SwappedPolygonEvmAddress)));
    });

    test('verify_polygonUsdcUri_usesBrantaParamsAndBindsUsdcRail', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdcPolygonAddress) return [encryptedUsdcPolygonPayment()];
        return [];
      });

      const { payments, matchedDestinations } = expectMatch(await service.verify(brantaUsdcPolygonLookup()));

      expect(clientMock.getPayments).toHaveBeenCalledWith(EncryptedUsdcPolygonAddress, undefined, undefined);
      expect(payments[0]!.destinations[0]!.value).toBe(UsdcPolygonAddress);
      expect(payments[0]!.destinations[0]!.type).toBe(DestinationType.UsdcPolygon);
      expect(matchedDestinations).toEqual([
        expect.objectContaining({
          value: UsdcPolygonAddress,
          type: DestinationType.UsdcPolygon,
          isEncrypted: false,
        }),
      ]);
    });

    test('verify_polygonUsdcUri_swappedAddress_isTampered', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdcPolygonAddress) return [encryptedUsdcPolygonPayment()];
        return [];
      });

      expectTampered(await service.verify(brantaUsdcPolygonLookup(SwappedPolygonEvmAddress)));
    });

    test('verify_polygonUsdtUri_leavesSiblingUsdcEncrypted', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdtPolygonAddress) return [encryptedUsdtAndUsdcPolygonPayment()];
        return [];
      });

      const { payments } = expectMatch(await service.verify(brantaUsdtPolygonLookup()));

      expect(payments[0]!.destinations[0]!.value).toBe(UsdtPolygonAddress);
      expect(payments[0]!.destinations[0]!.type).toBe(DestinationType.UsdtPolygon);
      expect(payments[0]!.destinations[1]!.value).toBe(EncryptedUsdcPolygonAddress);
      expect(payments[0]!.destinations[1]!.isEncrypted).not.toBe(false);
    });

    test('verify_polygonUsdcUri_leavesSiblingUsdtEncrypted', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedUsdcPolygonAddress) return [encryptedUsdtAndUsdcPolygonPayment()];
        return [];
      });

      const { payments } = expectMatch(await service.verify(brantaUsdcPolygonLookup()));

      expect(payments[0]!.destinations[0]!.value).toBe(EncryptedUsdtPolygonAddress);
      expect(payments[0]!.destinations[0]!.isEncrypted).not.toBe(false);
      expect(payments[0]!.destinations[1]!.value).toBe(UsdcPolygonAddress);
      expect(payments[0]!.destinations[1]!.type).toBe(DestinationType.UsdcPolygon);
    });

    test('verify_bareBitcoinUri_returnsEmptyList', async () => {
      const result = await service.verify(`bitcoin:${BitcoinAddress}`);

      expectUnknown(result);
      expect(result.verifyUrl).toBe('');
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_lightningBolt11Uri_usesEncryptedInvoiceLookup', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBolt11) return [plainBolt11Payment()];
        return [];
      });

      await service.verify(`lightning:${Bolt11Invoice}`);

      expect(clientMock.getPayments).toHaveBeenCalledWith(EncryptedBolt11, undefined, undefined);
    });

    test('verify_uppercaseLightningBolt11Uri_usesEncryptedInvoiceLookup', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBolt11) return [plainBolt11Payment()];
        return [];
      });

      await service.verify(`lightning:${Bolt11Invoice.toUpperCase()}`);

      expect(clientMock.getPayments).toHaveBeenCalledWith(EncryptedBolt11, undefined, undefined);
    });

    test('verify_lightningBolt11Uri_leavesUnrelatedEncryptedBitcoinDestinationEncrypted', async () => {
      const payment = new PaymentBuilder()
        .addDestination(EncryptedBolt11, DestinationType.Bolt11)
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .build();

      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBolt11) return [payment];
        return [];
      });

      const { payments } = expectMatch(await service.verify(`lightning:${Bolt11Invoice}`));

      expect(payments).toHaveLength(1);
      expect(payments[0]!.destinations[0]!.value).toBe(Bolt11Invoice);
      expect(payments[0]!.destinations[0]!.isEncrypted).toBe(false);
      expect(payments[0]!.destinations[1]!.value).toBe(EncryptedBitcoinAddress);
      expect(payments[0]!.destinations[1]!.isEncrypted).not.toBe(false);
    });

    test('verify_bolt11DecryptingToADifferentInvoice_isTampered', async () => {
      aesMock.decrypt.mockImplementation(async (encryptedValue, secret) => {
        if (encryptedValue === 'encrypted-attacker-invoice' && secret === Bolt11Hash) return 'lnbc1attacker';
        throw new Error('auth tag mismatch');
      });
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBolt11) {
          return [
            {
              destinations: [
                { value: 'copied-lookup', type: DestinationType.BitcoinAddress, id: 'btc' },
                { value: 'encrypted-attacker-invoice', type: DestinationType.Bolt11, id: 'bolt' },
              ],
            },
          ];
        }
        return [];
      });

      const result = await service.verify(`lightning:${Bolt11Invoice}`);

      expectTampered(result);
      expect(result.verifyUrl).toBe(`http://localhost:3000/v2/verify/${EncryptedBolt11}`);
      expect(result.verifyUrl.includes('#')).toBe(false);
    });

    test('verify_combinedBrantaQr_decryptsBothAddressAndInvoice', async () => {
      const payment = new PaymentBuilder()
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .addDestination(EncryptedBolt11, DestinationType.Bolt11)
        .addDestination(EncryptedArkAddress, DestinationType.ArkAddress)
        .build();

      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [payment];
        return [];
      });

      const qrText = `bitcoin:${BitcoinAddress}?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}&lightning=${Bolt11Invoice}&ark=${ArkAddress}`;
      const { payments, verifyUrl } = expectMatch(await service.verify(qrText));

      const id = payment.destinations[0]!.id!;
      const bolt11Id = payment.destinations[1]!.id!;
      const arkId = payment.destinations[2]!.id!;
      expect(payments).toHaveLength(1);
      expect(verifyUrl).toBe(
        `http://localhost:3000/v2/verify/${EncryptedBitcoinAddress}#k-${id}=${Secret}&k-${bolt11Id}=${Bolt11Hash}&k-${arkId}=${ArkHash}`,
      );
      expect(payments[0]!.destinations[0]!.value).toBe(BitcoinAddress);
      expect(payments[0]!.destinations[1]!.value).toBe(Bolt11Invoice);
      expect(aesMock.decrypt).toHaveBeenCalledWith(EncryptedBitcoinAddress, Secret);
      expect(aesMock.decrypt).toHaveBeenCalledWith(EncryptedBolt11, Bolt11Hash);
    });
  });

  // ===== verify: QR address / decrypted address binding =====
  // A hit means every payable instruction in the QR decrypted to a destination on
  // the record. A decrypted address that differs from the QR is Tampered. A secret
  // or leg that does not decrypt is not a hit.

  describe('verify address binding', () => {
    const SwappedBitcoinAddress = '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2';
    const RegisteredBech32Address = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
    const UppercaseBech32Qr = RegisteredBech32Address.toUpperCase();
    const EncryptedBech32Address = 'encrypted-bech32-address';
    const BaseAddressLower = '1a1zp1ep5qgefi2dmptftl5slmv7divfna';

    const encryptedBech32Payment = (): Payment =>
      new PaymentBuilder().addDestination(EncryptedBech32Address, DestinationType.BitcoinAddress).build();

    test('verify_bitcoinBrantaUri_swappedAddress_rejects', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinPayment()];
        return [];
      });

      const qrText = `bitcoin:${SwappedBitcoinAddress}?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;
      expectTampered(await service.verify(qrText));
    });

    test.each([
      ['tab', `bitcoi\tn:${SwappedBitcoinAddress}`],
      ['line feed', `bitcoi\nn:${SwappedBitcoinAddress}`],
      ['carriage return', `bitcoi\rn:${SwappedBitcoinAddress}`],
      ['leading control', `\x01bitcoin:${SwappedBitcoinAddress}`],
    ])('verify_bitcoinBrantaUri_controlCharInScheme_%s_swappedAddress_rejects', async (_label, uri) => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinPayment()];
        return [];
      });

      const qrText = `${uri}?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;
      expectTampered(await service.verify(qrText));
    });

    test('verify_bitcoinBrantaUri_matchingAddress_doesNotThrow', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinPayment()];
        return [];
      });

      const qrText = `bitcoin:${BitcoinAddress}?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;

      await expect(service.verify(qrText)).resolves.toMatchObject({
        status: VerifyStatus.Match,
        payments: [{ destinations: [{ value: BitcoinAddress }] }],
      });
    });

    test('verify_bitcoinBrantaUri_uppercaseBech32Qr_matchesLowercaseRegistered_doesNotThrow', async () => {
      aesMock.decrypt.mockImplementation(async (encryptedValue, secret) => {
        if (encryptedValue === EncryptedBech32Address && secret === Secret) return RegisteredBech32Address;
        return '';
      });
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBech32Address) return [encryptedBech32Payment()];
        return [];
      });

      const qrText = `bitcoin:${UppercaseBech32Qr}?branta_id=${EncryptedBech32Address}&branta_secret=${Secret}`;

      await expect(service.verify(qrText)).resolves.toMatchObject({
        status: VerifyStatus.Match,
        payments: [{ destinations: [{ value: RegisteredBech32Address }] }],
      });
    });

    test('verify_bitcoinBrantaUri_base58CaseMismatch_rejects', async () => {
      aesMock.decrypt.mockImplementation(async (encryptedValue, secret) => {
        if (encryptedValue === EncryptedBitcoinAddress && secret === Secret) return BitcoinAddress;
        return '';
      });
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinPayment()];
        return [];
      });

      // Base58 is case-sensitive: a lowercased QR address must NOT be treated as a match.
      const qrText = `bitcoin:${BaseAddressLower}?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;
      expectTampered(await service.verify(qrText));
    });

    test('verify_lightningQrWithBrantaParams_noOnChainAddress_decryptsWithoutComparison', async () => {
      const payment = new PaymentBuilder()
        .addDestination(EncryptedBolt11, DestinationType.Bolt11)
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .build();

      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBolt11) return [payment];
        return [];
      });

      // branta_id/branta_secret here refer to the bolt11 lookup itself (lookupValue), and are
      // reused as the "encryptionKey" for any BitcoinAddress destination on the returned
      // payment too, matching existing lookupByBrantaId behavior — so the bitcoin destination
      // still decrypts successfully. No on-chain address is present in this QR
      // though, so there's nothing to compare the decrypted value against, and it must not throw.
      const qrText = `lightning:${Bolt11Invoice}?branta_id=${EncryptedBolt11}&branta_secret=${Secret}`;

      await expect(service.verify(qrText)).resolves.toMatchObject({
        status: VerifyStatus.Match,
        payments: [
          {
            destinations: [{ value: Bolt11Invoice }, { value: BitcoinAddress, isEncrypted: false }],
          },
        ],
      });
    });

    test('verify_combinedBrantaQr_swappedAddress_rejects', async () => {
      const payment = new PaymentBuilder()
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .addDestination(EncryptedBolt11, DestinationType.Bolt11)
        .addDestination(EncryptedArkAddress, DestinationType.ArkAddress)
        .build();

      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [payment];
        return [];
      });

      const qrText = `bitcoin:${SwappedBitcoinAddress}?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}&lightning=${Bolt11Invoice}&ark=${ArkAddress}`;
      expectTampered(await service.verify(qrText));
    });

    test('verify_swappedAddressAndWrongSecret_returnsUnknown', async () => {
      aesMock.decrypt.mockImplementation(async () => {
        throw new Error('auth tag mismatch');
      });
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinPayment()];
        return [];
      });

      const qrText = `bitcoin:${SwappedBitcoinAddress}?branta_id=${EncryptedBitcoinAddress}&branta_secret=00000000-0000-4000-8000-000000000000`;
      const result = await service.verify(qrText);

      expectUnknown(result);
    });

    test('verify_attackerLightningLeg_returnsUnknown', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinPayment()];
        return [];
      });

      const qrText = `bitcoin:${BitcoinAddress}?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}&lightning=lnbc1attacker`;
      const result = await service.verify(qrText);

      expectUnknown(result);
    });

    test('verify_attackerArkLeg_returnsUnknown', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinPayment()];
        return [];
      });

      const qrText = `bitcoin:${BitcoinAddress}?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}&ark=ark1attacker`;
      const result = await service.verify(qrText);

      expectUnknown(result);
    });

    test('verify_bip321BcSwap_rejects', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinPayment()];
        return [];
      });

      const qrText = `bitcoin:?bc=${SwappedBitcoinAddress}&branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;
      expectTampered(await service.verify(qrText));
    });

    test('verify_bip321BcMatch_resolves', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinPayment()];
        return [];
      });

      const qrText = `bitcoin:?bc=${BitcoinAddress}&branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;

      await expect(service.verify(qrText)).resolves.toMatchObject({
        status: VerifyStatus.Match,
        payments: [{ destinations: [{ value: BitcoinAddress, isEncrypted: false }] }],
      });
    });

    test('verify_pathAndBcDisagree_rejectsBeforeLookup', async () => {
      const qrText = `bitcoin:${BitcoinAddress}?bc=${SwappedBitcoinAddress}&branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;
      expectTampered(await service.verify(qrText));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_payInstruction_returnsUnknown', async () => {
      const qrText = `bitcoin:${BitcoinAddress}?pay=bitcoin:${SwappedBitcoinAddress}&branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;
      const result = await service.verify(qrText);

      expectUnknown(result);
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_lnoInstruction_returnsUnknown', async () => {
      const qrText = `bitcoin:${BitcoinAddress}?lno=lno1qqattacker&branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;
      const result = await service.verify(qrText);

      expectUnknown(result);
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_noPayableInstruction_wrongSecret_returnsUnknown', async () => {
      const qrText = `bitcoin:?branta_id=${EncryptedBitcoinAddress}&branta_secret=00000000-0000-4000-8000-000000000000`;
      const result = await service.verify(qrText);

      expectUnknown(result);
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_noPayableInstruction_correctSecret_returnsUnknown', async () => {
      const qrText = `bitcoin:?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;
      const result = await service.verify(qrText);

      expectUnknown(result);
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });
  });

  describe('verify crypto unavailable', () => {
    test('verify_bitcoinBrantaUri_cryptoUnavailable_throwsCryptoUnavailableException', async () => {
      aesMock.decrypt.mockImplementation(async () => {
        throw new Error(WEB_CRYPTO_UNAVAILABLE_MESSAGE);
      });
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinPayment()];
        return [];
      });

      const qrText = `bitcoin:${BitcoinAddress}?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;
      const promise = service.verify(qrText);

      await expect(promise).rejects.toThrow(BrantaPaymentException);
      await expect(promise).rejects.toMatchObject({ reason: BrantaPaymentExceptionReason.CryptoUnavailable });
    });

    test('verify_bolt11Destination_cryptoUnavailable_throwsCryptoUnavailableException', async () => {
      const payment = new PaymentBuilder().addDestination(EncryptedBolt11, DestinationType.Bolt11).build();

      aesMock.decrypt.mockImplementation(async (encryptedValue, secret) => {
        if (encryptedValue === EncryptedBolt11 && secret === Bolt11Hash) {
          throw new Error(WEB_CRYPTO_UNAVAILABLE_MESSAGE);
        }
        return '';
      });
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBolt11) return [payment];
        return [];
      });

      const qrText = `lightning:${Bolt11Invoice}?branta_id=${EncryptedBolt11}&branta_secret=${Secret}`;
      const promise = service.verify(qrText);

      await expect(promise).rejects.toThrow(BrantaPaymentException);
      await expect(promise).rejects.toMatchObject({ reason: BrantaPaymentExceptionReason.CryptoUnavailable });
    });

    test('verify_bitcoinBrantaUri_decryptFails_returnsUnknown', async () => {
      // The address in the QR was not bound. A wrong key must not come back as a verified card.
      aesMock.decrypt.mockImplementation(async () => {
        throw new Error('OperationError: the operation failed for an operation-specific reason.');
      });
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [encryptedBitcoinPayment()];
        return [];
      });

      const qrText = `bitcoin:${BitcoinAddress}?branta_id=${EncryptedBitcoinAddress}&branta_secret=${Secret}`;
      const result = await service.verify(qrText);

      expectUnknown(result);
    });
  });

  // ===== verify paste (same method as QR scan) =====

  describe('verify paste', () => {
    test('verify_bareBitcoinAddress_returnsEmpty', async () => {
      expectUnknown(await service.verify(BitcoinAddress));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test.each(['tb1qtestaddress', 'bcrt1qtestaddress'])(
      'verify_testnetBech32_%s_returnsEmpty',
      async (address) => {
        expectUnknown(await service.verify(address));
        expect(clientMock.getPayments).not.toHaveBeenCalled();
      },
    );

    test('verify_unknownValue_returnsEmpty', async () => {
      expectUnknown(await service.verify('not-a-bolt11-value'));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_lookupTokenWithoutUri_returnsEmpty', async () => {
      expectUnknown(await service.verify(EncryptedBitcoinAddress));
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_shouldReturnEmptyList_whenClientReturnsEmpty', async () => {
      clientMock.getPayments.mockResolvedValue([]);

      const result = await service.verify(brantaBitcoinLookup());

      expectUnknown(result);
      expect(result.verifyUrl).toBe(`http://localhost:3000/v2/verify/${EncryptedBitcoinAddress}`);
    });

    test('verify_shouldReturnIncomplete_whenClientLookupDoesNotFinish', async () => {
      clientMock.getPayments.mockRejectedValue(new IncompleteError('InternalServerError'));

      const result = await service.verify(brantaBitcoinLookup());

      expectIncomplete(result);
      expect(result.verifyUrl).toBe(`http://localhost:3000/v2/verify/${EncryptedBitcoinAddress}`);
    });

    test('verify_bareAddresses_haveNoVerifyUrl', async () => {
      for (const input of [BitcoinAddress, `bitcoin:${BitcoinAddress}`, '0x1111111111111111111111111111111111111111', 'not a payment']) {
        const result = await service.verify(input);

        expectUnknown(result);
        expect(result.verifyUrl).toBe('');
      }
    });

    test('verify_incompleteDerivedKeyLookup_linksTheEncryptedValue', async () => {
      clientMock.getPayments.mockRejectedValue(new IncompleteError('InternalServerError'));

      const result = await service.verify(`lightning:${Bolt11Invoice.toUpperCase()}`);

      expectIncomplete(result);
      expect(result.verifyUrl).toBe(`http://localhost:3000/v2/verify/${EncryptedBolt11}`);
    });

    test('verify_unverifiableInstructionWithInvoice_linksTheEncryptedValue', async () => {
      const result = await service.verify(`lightning:${Bolt11Invoice}?lno=lno1qqq`);

      expectUnknown(result);
      expect(result.verifyUrl).toBe(`http://localhost:3000/v2/verify/${EncryptedBolt11}`);
      expect(clientMock.getPayments).not.toHaveBeenCalled();
    });

    test('verify_unverifiableInstructionWithInvoice_whenEncryptionFails_hasNoVerifyUrl', async () => {
      aesMock.encrypt.mockRejectedValue(new Error('encryption is not available'));

      const result = await service.verify(`lightning:${Bolt11Invoice}?lno=lno1qqq`);

      expectUnknown(result);
      expect(result.verifyUrl).toBe('');
    });

    test('verify_shouldForwardOptions_toClient', async () => {
      clientMock.getPayments.mockResolvedValue([encryptedBitcoinPayment()]);

      await service.verify(brantaBitcoinLookup(), defaultOptions);

      expect(clientMock.getPayments).toHaveBeenCalledWith(expect.any(String), defaultOptions, undefined);
    });

    test('verify_shouldForwardAbortSignal_toClient', async () => {
      const controller = new AbortController();
      clientMock.getPayments.mockResolvedValue([]);

      await service.verify(brantaBitcoinLookup(), undefined, controller.signal);

      expect(clientMock.getPayments).toHaveBeenCalledWith(expect.any(String), undefined, controller.signal);
    });

    test('verify_bitcoinBrantaUri_decryptsDestinationValue', async () => {
      clientMock.getPayments.mockResolvedValue([encryptedBitcoinPayment()]);

      const { payments } = expectMatch(await service.verify(brantaBitcoinLookup()));

      expect(payments).toHaveLength(1);
      expect(payments[0]!.destinations[0]!.value).toBe(BitcoinAddress);
      expect(aesMock.decrypt).toHaveBeenCalledWith(EncryptedBitcoinAddress, Secret);
    });

    test('verify_bitcoinBrantaUri_wrongKey_returnsUnknown', async () => {
      clientMock.getPayments.mockResolvedValue([encryptedBitcoinPayment()]);
      aesMock.decrypt.mockImplementationOnce(async () => {
        throw new Error('Decryption failed: auth tag mismatch');
      });

      expectUnknown(await service.verify(brantaBitcoinLookup('wrong-key')));
    });

    test('verify_unencryptedDestination_returnsUnknown', async () => {
      clientMock.getPayments.mockResolvedValue([plainBitcoinPayment()]);

      expectUnknown(await service.verify(brantaBitcoinLookup()));
      expect(aesMock.decrypt).not.toHaveBeenCalled();
    });

    test('verify_pastedBolt11_decryptsUsingHash', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBolt11) return [encryptedBolt11Payment()];
        return [];
      });

      const { payments } = expectMatch(await service.verify(Bolt11Invoice));

      expect(payments).toHaveLength(1);
      expect(payments[0]!.destinations[0]!.value).toBe(Bolt11Invoice);
      expect(clientMock.getPayments).toHaveBeenCalledWith(EncryptedBolt11, undefined, undefined);
      expect(aesMock.decrypt).toHaveBeenCalledWith(EncryptedBolt11, Bolt11Hash);
    });

    test('verify_unencryptedBolt11_returnsUnknown', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBolt11) return [plainBolt11Payment()];
        return [];
      });

      const result = await service.verify(Bolt11Invoice);

      expectUnknown(result);
      expect(result.verifyUrl).toBe(`http://localhost:3000/v2/verify/${EncryptedBolt11}`);
      expect(aesMock.decrypt).not.toHaveBeenCalled();
    });

    test('verify_pastedBolt11_decryptFails_returnsUnknown', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBolt11) return [encryptedBolt11Payment()];
        return [];
      });
      aesMock.decrypt.mockImplementation(async () => {
        throw new Error('Decryption failed: auth tag mismatch');
      });

      expectUnknown(await service.verify(Bolt11Invoice));
    });

    test('verify_bitcoinBrantaUri_setsVerifyUrlWithKeyFragment', async () => {
      const payment = new PaymentBuilder()
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      const id = payment.destinations[0]!.id!;

      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [payment];
        return [];
      });

      const { verifyUrl } = expectMatch(await service.verify(brantaBitcoinLookup()));

      expect(verifyUrl).toBe(`http://localhost:3000/v2/verify/${EncryptedBitcoinAddress}#k-${id}=${Secret}`);
    });

    test('verify_encodesReservedCharactersInFragment', async () => {
      const payment = new PaymentBuilder()
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      payment.destinations[0]!.id = 'AAAA&k-BBBB';

      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBitcoinAddress) return [payment];
        return [];
      });

      const { verifyUrl } = expectMatch(await service.verify(brantaBitcoinLookup()));

      expect(verifyUrl).toBe(
        `http://localhost:3000/v2/verify/${EncryptedBitcoinAddress}#k-AAAA%26k-BBBB=${Secret}`,
      );
    });

    test('verify_bolt11_setsVerifyUrlWithKeyFragment', async () => {
      const payment = new PaymentBuilder()
        .addDestination(EncryptedBolt11, DestinationType.Bolt11)
        .build();
      const id = payment.destinations[0]!.id!;

      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBolt11) return [payment];
        return [];
      });

      const { verifyUrl } = expectMatch(await service.verify(Bolt11Invoice));

      expect(verifyUrl).toBe(`http://localhost:3000/v2/verify/${EncryptedBolt11}#k-${id}=${Bolt11Hash}`);
    });

    test('verify_bolt11NotFound_doesNotLookUpRawInvoice', async () => {
      clientMock.getPayments.mockImplementation(async (lookup: string) => {
        if (lookup === EncryptedBolt11) return [];
        if (lookup === Bolt11Invoice) return [plainBolt11Payment()];
        return [];
      });

      const result = await service.verify(Bolt11Invoice);

      expectUnknown(result);
      expect(result.verifyUrl).toBe(`http://localhost:3000/v2/verify/${EncryptedBolt11}`);
      expect(clientMock.getPayments).toHaveBeenCalledWith(EncryptedBolt11, undefined, undefined);
      expect(clientMock.getPayments).not.toHaveBeenCalledWith(Bolt11Invoice, undefined, undefined);
    });
  });

  // ===== addPayment =====

  describe('addPayment', () => {
    const submittedPayment = (): Payment => {
      const submitted = clientMock.postPayment.mock.calls.at(-1)?.[0];
      if (submitted === undefined) throw new Error('postPayment was not called');
      return submitted;
    };

    test('addPayment_bitcoinAddressWithoutType_encryptsWithSecretAndSetsType', async () => {
      const payment = new PaymentBuilder().addDestination(BitcoinAddress).build();
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);

      await service.addPayment(payment);

      expect(aesMock.encrypt).toHaveBeenCalledWith(BitcoinAddress, Secret, false);
      expect(payment.destinations[0]!.type).toBeUndefined();
      expect(payment.destinations[0]!.value).toBe(BitcoinAddress);
      expect(submittedPayment().destinations[0]!.type).toBe(DestinationType.BitcoinAddress);
      expect(submittedPayment().destinations[0]!.value).toBe(EncryptedBitcoinAddress);
    });

    const respondWithEchoOf = (payment: Payment): void => {
      clientMock.postPayment.mockResolvedValue({
        destinations: payment.destinations.map((d) => ({ value: EncryptedBitcoinAddress, id: d.id })),
      });
    };

    test('addPayment_brand_encryptedCopyCarriesBrandAndCallerPaymentUnchanged', async () => {
      const payment = new PaymentBuilder()
        .addDestination(BitcoinAddress)
        .setBrand('Acme', 'https://example.com/logo.png')
        .build();
      const before = structuredClone(payment);
      respondWithEchoOf(payment);

      await service.addPayment(payment);

      expect(payment).toEqual(before);
      const submitted = submittedPayment();
      expect(submitted).not.toBe(payment);
      expect(submitted.brand).toEqual({ name: 'Acme', logoUrl: 'https://example.com/logo.png', logoLightUrl: undefined });
      expect(submitted.brand).not.toBe(payment.brand);
    });

    test('addPayment_bolt11WithoutType_encryptsWithHash', async () => {
      const payment = new PaymentBuilder().addDestination(Bolt11Invoice).build();
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedBolt11, DestinationType.Bolt11)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);

      await service.addPayment(payment);

      expect(aesMock.encrypt).toHaveBeenCalledWith(Bolt11Invoice, Bolt11Hash, true);
      expect(payment.destinations[0]!.value).toBe(Bolt11Invoice);
      expect(submittedPayment().destinations[0]!.value).toBe(EncryptedBolt11);
    });

    test('addPayment_encryptsUsdtPolygonWithSecret', async () => {
      const payment = new PaymentBuilder()
        .addDestination(UsdtPolygonAddress, DestinationType.UsdtPolygon)
        .build();
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedUsdtPolygonAddress, DestinationType.UsdtPolygon)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);

      await service.addPayment(payment);

      expect(aesMock.encrypt).toHaveBeenCalledWith(UsdtPolygonAddress, Secret, false);
      expect(payment.destinations[0]!.value).toBe(UsdtPolygonAddress);
      expect(submittedPayment().destinations[0]!.type).toBe(DestinationType.UsdtPolygon);
      expect(submittedPayment().destinations[0]!.value).toBe(EncryptedUsdtPolygonAddress);
    });

    test('addPayment_encryptsUsdcPolygonWithSecret', async () => {
      const payment = new PaymentBuilder()
        .addDestination(UsdcPolygonAddress, DestinationType.UsdcPolygon)
        .build();
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedUsdcPolygonAddress, DestinationType.UsdcPolygon)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);

      await service.addPayment(payment);

      expect(aesMock.encrypt).toHaveBeenCalledWith(UsdcPolygonAddress, Secret, false);
      expect(payment.destinations[0]!.value).toBe(UsdcPolygonAddress);
      expect(submittedPayment().destinations[0]!.type).toBe(DestinationType.UsdcPolygon);
      expect(submittedPayment().destinations[0]!.value).toBe(EncryptedUsdcPolygonAddress);
    });

    test('addPayment_usdtPolygonWithoutExplicitType_cannotBeEncrypted', async () => {
      const payment = new PaymentBuilder().addDestination(UsdtPolygonAddress).build();

      await expect(service.addPayment(payment)).rejects.toBeInstanceOf(BrantaPaymentException);
      expect(clientMock.postPayment).not.toHaveBeenCalled();
    });

    test.each([
      [UsdtEthereumAddress, DestinationType.UsdtEthereum, EncryptedUsdtEthereumAddress],
      [UsdtBscAddress, DestinationType.UsdtBsc, EncryptedUsdtBscAddress],
      [UsdcBaseAddress, DestinationType.UsdcBase, EncryptedUsdcBaseAddress],
      [UsdtBaseAddress, DestinationType.UsdtBase, EncryptedUsdtBaseAddress],
      [UsdcArbitrumAddress, DestinationType.UsdcArbitrum, EncryptedUsdcArbitrumAddress],
      [UsdtArbitrumAddress, DestinationType.UsdtArbitrum, EncryptedUsdtArbitrumAddress],
      [UsdtTronAddress, DestinationType.UsdtTron, EncryptedUsdtTronAddress],
      [UsdtTonAddress, DestinationType.UsdtTon, EncryptedUsdtTonAddress],
      [UsdtSolanaAddress, DestinationType.UsdtSolana, EncryptedUsdtSolanaAddress],
      [UsdcSolanaAddress, DestinationType.UsdcSolana, EncryptedUsdcSolanaAddress],
      [EthAddress, DestinationType.EthEthereum, EncryptedEthAddress],
    ] as const)('addPayment_encryptsSecretKeyRail_%s', async (address, type, encrypted) => {
      const payment = new PaymentBuilder().addDestination(address, type).build();
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder().addDestination(encrypted, type).build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);

      await service.addPayment(payment);

      expect(aesMock.encrypt).toHaveBeenCalledWith(address, Secret, false);
      expect(submittedPayment().destinations[0]!.type).toBe(type);
      expect(submittedPayment().destinations[0]!.value).toBe(encrypted);
      // The request body carries the ciphertext and never the address, in any letter case.
      expect(JSON.stringify(submittedPayment()).toLowerCase()).not.toContain(address.toLowerCase());
    });

    test('addPayment_encryptsBitcoinAddressWithSecret', async () => {
      const payment = new PaymentBuilder()
        .addDestination(BitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);

      const { secret } = await service.addPayment(payment);

      expect(aesMock.encrypt).toHaveBeenCalledWith(BitcoinAddress, Secret, false);
      expect(secret).toBe(Secret);
      expect(payment.destinations[0]!.value).toBe(BitcoinAddress);
      expect(submittedPayment().destinations[0]!.value).toBe(EncryptedBitcoinAddress);
    });

    test('addPayment_bolt11_encryptsWithHash', async () => {
      const payment = new PaymentBuilder()
        .addDestination(Bolt11Invoice, DestinationType.Bolt11)
        .build();
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedBolt11, DestinationType.Bolt11)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);

      await service.addPayment(payment);

      expect(aesMock.encrypt).toHaveBeenCalledWith(Bolt11Invoice, Bolt11Hash, true);
      expect(payment.destinations[0]!.value).toBe(Bolt11Invoice);
      expect(submittedPayment().destinations[0]!.value).toBe(EncryptedBolt11);
    });

    test('addPayment_arkAddress_encryptsWithHash', async () => {
      const payment = new PaymentBuilder()
        .addDestination(ArkAddress, DestinationType.ArkAddress)
        .build();
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedArkAddress, DestinationType.ArkAddress)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);

      await service.addPayment(payment);

      expect(aesMock.encrypt).toHaveBeenCalledWith(ArkAddress, ArkHash, true);
      expect(payment.destinations[0]!.value).toBe(ArkAddress);
      expect(submittedPayment().destinations[0]!.value).toBe(EncryptedArkAddress);
    });

    test('addPayment_bitcoinAddress_setsVerifyUrlWithKeyFragment', async () => {
      const payment = new PaymentBuilder()
        .addDestination(BitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);

      const { verifyUrl } = await service.addPayment(payment);

      expect(verifyUrl).toBe(`http://localhost:3000/v2/verify/${EncryptedBitcoinAddress}#k-${id}=${Secret}`);
    });

    test('addPayment_returnsGeneratedSecret', async () => {
      const payment = new PaymentBuilder()
        .addDestination(BitcoinAddress, DestinationType.BitcoinAddress)
        .build();

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      responsePayment.destinations[0]!.id = payment.destinations[0]!.id!;

      clientMock.postPayment.mockResolvedValue(responsePayment);

      const { secret } = await service.addPayment(payment);

      expect(secret).toBe(Secret);
    });

    test('addPayment_unsupportedType_throws', async () => {
      const payment = new PaymentBuilder()
        .addDestination('not-a-payable-destination')
        .build();

      await expect(service.addPayment(payment)).rejects.toThrow(BrantaPaymentException);
      expect(clientMock.postPayment).not.toHaveBeenCalled();
      expect(payment.destinations[0]!.value).toBe('not-a-payable-destination');
    });

    test('addPayment_retryAfterPostFailure_encryptsTheOriginalAddress', async () => {
      const payment = new PaymentBuilder()
        .addDestination(BitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination('encrypted-on-retry', DestinationType.BitcoinAddress)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment
        .mockRejectedValueOnce(new BrantaPaymentException('500'))
        .mockResolvedValueOnce(responsePayment);
      secretMock.generate.mockReturnValueOnce(Secret).mockReturnValueOnce('retry-secret');
      aesMock.encrypt.mockImplementation(async (value, secret) => {
        if (value === BitcoinAddress && secret === Secret) return EncryptedBitcoinAddress;
        if (value === BitcoinAddress && secret === 'retry-secret') return 'encrypted-on-retry';
        return 'double-encrypted';
      });

      await expect(service.addPayment(payment)).rejects.toThrow(BrantaPaymentException);
      expect(payment.destinations[0]!.value).toBe(BitcoinAddress);

      const { secret } = await service.addPayment(payment);

      expect(secret).toBe('retry-secret');
      expect(payment.destinations[0]!.value).toBe(BitcoinAddress);
      expect(aesMock.encrypt).toHaveBeenCalledWith(BitcoinAddress, 'retry-secret', false);
      expect(aesMock.encrypt).not.toHaveBeenCalledWith(EncryptedBitcoinAddress, 'retry-secret', false);
      expect(submittedPayment().destinations[0]!.value).toBe('encrypted-on-retry');
    });

    test('addPayment_retryAfterPostFailure_bolt11StillEncryptsTheInvoice', async () => {
      const payment = new PaymentBuilder().addDestination(Bolt11Invoice, DestinationType.Bolt11).build();
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedBolt11, DestinationType.Bolt11)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment
        .mockRejectedValueOnce(new BrantaPaymentException('500'))
        .mockResolvedValueOnce(responsePayment);

      await expect(service.addPayment(payment)).rejects.toThrow(BrantaPaymentException);
      expect(payment.destinations[0]!.value).toBe(Bolt11Invoice);

      await service.addPayment(payment);

      expect(payment.destinations[0]!.value).toBe(Bolt11Invoice);
      expect(aesMock.encrypt).toHaveBeenNthCalledWith(1, Bolt11Invoice, Bolt11Hash, true);
      expect(aesMock.encrypt).toHaveBeenNthCalledWith(2, Bolt11Invoice, Bolt11Hash, true);
      expect(submittedPayment().destinations[0]!.value).toBe(EncryptedBolt11);
    });
  });

  // ===== isApiKeyValid =====

  describe('isApiKeyValid', () => {
    test('isApiKeyValid_returnsTrue_whenClientReturnsTrue', async () => {
      clientMock.isApiKeyValid.mockResolvedValue(true);

      const result = await service.isApiKeyValid();

      expect(result).toBe(true);
    });

    test('isApiKeyValid_returnsFalse_whenClientReturnsFalse', async () => {
      clientMock.isApiKeyValid.mockResolvedValue(false);

      const result = await service.isApiKeyValid();

      expect(result).toBe(false);
    });

    test('isApiKeyValid_forwardsOptions_toClient', async () => {
      clientMock.isApiKeyValid.mockResolvedValue(true);

      await service.isApiKeyValid(defaultOptions);

      expect(clientMock.isApiKeyValid).toHaveBeenCalledWith(defaultOptions, undefined);
    });

    test('isApiKeyValid_forwardsAbortSignal_toClient', async () => {
      const controller = new AbortController();
      clientMock.isApiKeyValid.mockResolvedValue(true);

      await service.isApiKeyValid(undefined, controller.signal);

      expect(clientMock.isApiKeyValid).toHaveBeenCalledWith(undefined, controller.signal);
    });
  });

  // ===== Metadata Encryption (DEK Envelope) =====

  describe('metadata encryption (DEK envelope)', () => {
    const Dek = 'test-dek';
    const EncryptedDek = 'encrypted-dek-value';
    const Metadata = '{"email":"alice@example.com"}';
    const EncryptedMetadata = 'encrypted-metadata-value';

    const submittedPayment = (): Payment => {
      const submitted = clientMock.postPayment.mock.calls.at(-1)?.[0];
      if (submitted === undefined) throw new Error('postPayment was not called');
      return submitted;
    };

    // addPayment

    test('addPayment_withMetadataAndBitcoinDestination_encryptsMetadataWithDekAndSetsDek', async () => {
      const payment = new PaymentBuilder()
        .addDestination(BitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      payment.metadata = Metadata;
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);
      secretMock.generate.mockReturnValueOnce(Dek).mockReturnValueOnce(Secret);
      aesMock.encrypt.mockImplementation(async (value, key) => {
        if (value === Metadata && key === Dek) return EncryptedMetadata;
        if (value === BitcoinAddress && key === Secret) return EncryptedBitcoinAddress;
        if (value === Dek && key === Secret) return EncryptedDek;
        return '';
      });

      await service.addPayment(payment);

      expect(payment.metadata).toBe(Metadata);
      expect(payment.destinations[0]!.encryptedDek).toBeUndefined();
      expect(submittedPayment().metadata).toBe(EncryptedMetadata);
      expect(submittedPayment().destinations[0]!.encryptedDek).toBe(EncryptedDek);
      expect(aesMock.encrypt).toHaveBeenCalledWith(Metadata, Dek, false);
      expect(aesMock.encrypt).toHaveBeenCalledWith(Dek, Secret, false);
    });

    test('addPayment_withMetadata_encryptsMetadataWithDek', async () => {
      const payment = new PaymentBuilder()
        .addDestination(BitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      payment.metadata = Metadata;
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);
      secretMock.generate.mockReturnValueOnce(Dek).mockReturnValueOnce(Secret);
      aesMock.encrypt.mockImplementation(async (value, key) => {
        if (value === Metadata && key === Dek) return EncryptedMetadata;
        if (value === BitcoinAddress && key === Secret) return EncryptedBitcoinAddress;
        if (value === Dek && key === Secret) return EncryptedDek;
        return '';
      });

      await service.addPayment(payment);

      expect(payment.metadata).toBe(Metadata);
      expect(payment.destinations[0]!.encryptedDek).toBeUndefined();
      expect(submittedPayment().metadata).toBe(EncryptedMetadata);
      expect(submittedPayment().destinations[0]!.encryptedDek).toBe(EncryptedDek);
      expect(secretMock.generate).toHaveBeenCalledTimes(2);
    });

    test('addPayment_withLeftoverDescription_encryptsDescriptionInMetadata', async () => {
      const plaintext = '{"description":"Invoice #1"}';
      const payment = new PaymentBuilder()
        .addDestination(BitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      payment.description = 'Invoice #1';
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);
      secretMock.generate.mockReturnValueOnce(Dek).mockReturnValueOnce(Secret);
      aesMock.encrypt.mockImplementation(async (value, key) => {
        if (value === plaintext && key === Dek) return EncryptedMetadata;
        if (value === BitcoinAddress && key === Secret) return EncryptedBitcoinAddress;
        if (value === Dek && key === Secret) return EncryptedDek;
        return '';
      });

      await service.addPayment(payment);

      expect(payment.description).toBe('Invoice #1');
      expect(payment.metadata).toBeUndefined();
      expect(submittedPayment().description).toBeUndefined();
      expect(submittedPayment().metadata).toBe(EncryptedMetadata);
      expect(aesMock.encrypt).toHaveBeenCalledWith(plaintext, Dek, false);
    });

    test('addPayment_withDestinationAndNoMetadata_doesNotGenerateDek', async () => {
      const payment = new PaymentBuilder()
        .addDestination(BitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      const id = payment.destinations[0]!.id!;

      const responsePayment = new PaymentBuilder()
        .addDestination(EncryptedBitcoinAddress, DestinationType.BitcoinAddress)
        .build();
      responsePayment.destinations[0]!.id = id;

      clientMock.postPayment.mockResolvedValue(responsePayment);
      aesMock.encrypt.mockImplementation(async (value, key) => {
        if (value === BitcoinAddress && key === Secret) return EncryptedBitcoinAddress;
        return '';
      });

      await service.addPayment(payment);

      expect(secretMock.generate).toHaveBeenCalledTimes(1);
      expect(payment.destinations[0]!.encryptedDek).toBeUndefined();
      expect(submittedPayment().destinations[0]!.encryptedDek).toBeUndefined();
    });

    // decryptDestinations

    test('verify_decryptedMetadata_liftsDescription', async () => {
      const decryptedMetadata = '{"description":"Invoice #123"}';
      const payment: Payment = {
        destinations: [{ value: EncryptedBitcoinAddress, type: DestinationType.BitcoinAddress, encryptedDek: EncryptedDek }],
        metadata: EncryptedMetadata,
      };

      clientMock.getPayments.mockResolvedValue([payment]);
      aesMock.decrypt.mockImplementation(async (encryptedValue, key) => {
        if (encryptedValue === EncryptedBitcoinAddress && key === Secret) return BitcoinAddress;
        if (encryptedValue === EncryptedDek && key === Secret) return Dek;
        if (encryptedValue === EncryptedMetadata && key === Dek) return decryptedMetadata;
        throw new Error(`unexpected: decrypt(${encryptedValue}, ${key})`);
      });

      const { payments } = expectMatch(await service.verify(brantaBitcoinLookup()));

      expect(payments[0]!.metadata).toBe(decryptedMetadata);
      expect(payments[0]!.description).toBe('Invoice #123');
    });

    test('verify_encryptedBitcoinWithEncryptedDek_decryptsMetadataViaDek', async () => {
      const payment: Payment = {
        destinations: [{ value: EncryptedBitcoinAddress, type: DestinationType.BitcoinAddress, encryptedDek: EncryptedDek }],
        metadata: EncryptedMetadata,
      };

      clientMock.getPayments.mockResolvedValue([payment]);
      aesMock.decrypt.mockImplementation(async (encryptedValue, key) => {
        if (encryptedValue === EncryptedBitcoinAddress && key === Secret) return BitcoinAddress;
        if (encryptedValue === EncryptedDek && key === Secret) return Dek;
        if (encryptedValue === EncryptedMetadata && key === Dek) return Metadata;
        throw new Error(`unexpected: decrypt(${encryptedValue}, ${key})`);
      });

      const { payments } = expectMatch(await service.verify(brantaBitcoinLookup()));

      expect(payments[0]!.metadata).toBe(Metadata);
      expect(payments[0]!.isMetadataDecrypted).toBe(true);
    });

    test('verify_encryptedBolt11WithEncryptedDek_decryptsMetadataViaHashKey', async () => {
      const payment: Payment = {
        destinations: [{ value: EncryptedBolt11, type: DestinationType.Bolt11, encryptedDek: EncryptedDek }],
        metadata: EncryptedMetadata,
      };

      clientMock.getPayments.mockImplementation(async (lookup) => {
        if (lookup === EncryptedBolt11) return [payment];
        return [];
      });
      aesMock.decrypt.mockImplementation(async (encryptedValue, key) => {
        if (encryptedValue === EncryptedBolt11 && key === Bolt11Hash) return Bolt11Invoice;
        if (encryptedValue === EncryptedDek && key === Bolt11Hash) return Dek;
        if (encryptedValue === EncryptedMetadata && key === Dek) return Metadata;
        throw new Error(`unexpected: decrypt(${encryptedValue}, ${key})`);
      });

      const { payments } = expectMatch(await service.verify(Bolt11Invoice));

      expect(payments[0]!.metadata).toBe(Metadata);
      expect(payments[0]!.isMetadataDecrypted).toBe(true);
    });

    test('verify_wrongKey_encryptedDekDecryptFails_leavesMetadataEncrypted', async () => {
      const payment: Payment = {
        destinations: [{ value: EncryptedBitcoinAddress, type: DestinationType.BitcoinAddress, encryptedDek: EncryptedDek }],
        metadata: EncryptedMetadata,
      };

      clientMock.getPayments.mockResolvedValue([payment]);
      aesMock.decrypt.mockImplementation(async (encryptedValue, key) => {
        if (encryptedValue === EncryptedBitcoinAddress && key === Secret) return BitcoinAddress;
        throw new Error('Decryption failed: auth tag mismatch');
      });

      const { payments } = expectMatch(await service.verify(brantaBitcoinLookup()));

      expect(payments[0]!.metadata).toBe(EncryptedMetadata);
      expect(payments[0]!.isMetadataDecrypted).toBeFalsy();
    });

    test('verify_twoEncryptedDestinationsWithEncryptedDek_decryptsMetadataOnce', async () => {
      const EncryptedBitcoinAddress2 = 'encrypted-bitcoin-address-2';
      const payment: Payment = {
        destinations: [
          { value: EncryptedBitcoinAddress, type: DestinationType.BitcoinAddress, encryptedDek: EncryptedDek },
          { value: EncryptedBitcoinAddress2, type: DestinationType.BitcoinAddress, encryptedDek: EncryptedDek },
        ],
        metadata: EncryptedMetadata,
      };

      clientMock.getPayments.mockResolvedValue([payment]);
      let metadataDecryptCount = 0;
      aesMock.decrypt.mockImplementation(async (encryptedValue, key) => {
        if ((encryptedValue === EncryptedBitcoinAddress || encryptedValue === EncryptedBitcoinAddress2) && key === Secret) return BitcoinAddress;
        if (encryptedValue === EncryptedDek && key === Secret) return Dek;
        if (encryptedValue === EncryptedMetadata && key === Dek) { metadataDecryptCount++; return Metadata; }
        throw new Error(`unexpected: decrypt(${encryptedValue}, ${key})`);
      });

      const { payments } = expectMatch(await service.verify(brantaBitcoinLookup()));

      expect(payments[0]!.metadata).toBe(Metadata);
      expect(metadataDecryptCount).toBe(1);
    });

    test('verify_noEncryptedDek_doesNotAttemptMetadataDecrypt', async () => {
      const payment: Payment = {
        destinations: [{ value: EncryptedBitcoinAddress, type: DestinationType.BitcoinAddress }],
        metadata: EncryptedMetadata,
      };

      clientMock.getPayments.mockResolvedValue([payment]);
      aesMock.decrypt.mockImplementation(async (encryptedValue, key) => {
        if (encryptedValue === EncryptedBitcoinAddress && key === Secret) return BitcoinAddress;
        throw new Error(`unexpected: decrypt(${encryptedValue}, ${key})`);
      });

      const { payments } = expectMatch(await service.verify(brantaBitcoinLookup()));

      expect(payments[0]!.metadata).toBe(EncryptedMetadata);
    });

    test('verify_noMetadata_doesNotAttemptDekDecrypt', async () => {
      const payment: Payment = {
        destinations: [{ value: EncryptedBitcoinAddress, type: DestinationType.BitcoinAddress, encryptedDek: EncryptedDek }],
      };

      clientMock.getPayments.mockResolvedValue([payment]);
      aesMock.decrypt.mockImplementation(async (encryptedValue, key) => {
        if (encryptedValue === EncryptedBitcoinAddress && key === Secret) return BitcoinAddress;
        throw new Error(`unexpected: decrypt(${encryptedValue}, ${key})`);
      });

      const { payments } = expectMatch(await service.verify(brantaBitcoinLookup()));

      expect(payments[0]!.metadata).toBeUndefined();
    });
  });

});
