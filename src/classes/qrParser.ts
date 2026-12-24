import { DestinationType, evmTokenType, solanaTokenType, tonTokenType, tronTokenType } from '../enums/destinationType.js';
import {
  getDerivedKeyType,
  isArk,
  isBolt11,
  isBolt12,
  isSilentPayment,
  isSparkInvoice,
} from '../extensions/brantaExtensions.js';

export interface QrDestination {
  value: string;
  /** Rail this value belongs to. Set for bitcoin, ERC-681, Solana Pay, `tron:`, and `ton://transfer`. */
  type?: DestinationType;
  /** Visible address that participates in the secret-key swap check. */
  secretKey?: boolean;
}

const COLON_TO_QUESTION = /(?<=:)[^?]*/;

// `new URL()` drops tab/LF/CR anywhere and leading/trailing C0 controls before it
// reads the scheme. Typing and address extraction have to see that same text, or a
// control byte inside "bitcoin:" leaves the address untyped and the swap check never runs.
const normalizeQrText = (qrText: string): string => {
  let value = qrText.trim();
  const isC0OrSpace = (code: number): boolean => code <= 0x20;
  let start = 0;
  let end = value.length;
  while (start < end && isC0OrSpace(value.charCodeAt(start))) start++;
  while (end > start && isC0OrSpace(value.charCodeAt(end - 1))) end--;
  value = value.slice(start, end);
  return value.replace(/[\t\n\r]/g, '');
};

const tryParseUrl = (text: string): URL | undefined => {
  try {
    return new URL(text);
  } catch {
    return undefined;
  }
};

const getDestination = (text: string): string | undefined => {
  const match = COLON_TO_QUESTION.exec(text);
  return match ? match[0] : undefined;
};

const startsWithI = (value: string, prefix: string): boolean => value.toLowerCase().startsWith(prefix.toLowerCase());

const detectDestinationType = (value: string): DestinationType | undefined => {
  if (isBolt11(value)) return DestinationType.Bolt11;
  if (isBolt12(value)) return DestinationType.Bolt12;
  if (isArk(value)) return DestinationType.ArkAddress;
  if (isSilentPayment(value)) return DestinationType.SilentPayment;
  if (isSparkInvoice(value)) return DestinationType.SparkInvoice;
  if (
    value.startsWith('1') ||
    value.startsWith('3') ||
    startsWithI(value, 'bc1') ||
    startsWithI(value, 'tb1') ||
    startsWithI(value, 'bcrt1')
  ) {
    return DestinationType.BitcoinAddress;
  }
  return undefined;
};

const getDestinationType = (text: string): DestinationType | undefined => {
  if (startsWithI(text, 'bitcoin:')) return DestinationType.BitcoinAddress;
  if (startsWithI(text, 'lightning:')) {
    const dest = getDestination(text);
    if (dest && isBolt11(dest)) return DestinationType.Bolt11;
  }
  return undefined;
};

const EIP681_PATH = /^(0x[0-9a-fA-F]{40})@([0-9]+)\/transfer$/;
const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/i;

/** ERC-681 token transfer. Chain id and contract select one destination type. The deposit address is the `address` query param. */
const parseEip681 = (uri: URL): { type: DestinationType; address: string } | undefined => {
  const match = EIP681_PATH.exec(uri.pathname.replace(/^\//, ''));
  if (match === null) return undefined;
  const chainId = Number(match[2]);
  if (!Number.isSafeInteger(chainId)) return undefined;
  const type = evmTokenType(chainId, match[1]!);
  if (type === undefined) return undefined;
  const address = parseQueryString(uri.search).get('address');
  if (address === undefined || !EVM_ADDRESS.test(address)) return undefined;
  return { type, address };
};

/**
 * The raw text split once, the same way in every Branta SDK: after the first `:`, cut at the first `#`, then split
 * at the first `?`. Nothing is decoded or normalised, so the shape checks do not depend on a URL library.
 */
const splitRaw = (text: string): { path: string; query: string } => {
  const afterScheme = text.slice(text.indexOf(':') + 1);
  const hash = afterScheme.indexOf('#');
  const beforeFragment = hash === -1 ? afterScheme : afterScheme.slice(0, hash);
  const question = beforeFragment.indexOf('?');
  return question === -1
    ? { path: beforeFragment, query: '' }
    : { path: beforeFragment.slice(0, question), query: beforeFragment.slice(question + 1) };
};

/** True when a raw query has `key`, in any letter case, with any value, even empty or malformed. */
const hasQueryKey = (query: string, key: string): boolean =>
  query.split('&').some((part) => {
    const rawKey = part.split('=', 1)[0]!;
    let decoded = rawKey;
    try {
      decoded = decodeURIComponent(rawKey);
    } catch {
      // A key that does not decode is compared as written.
    }
    return decoded.toLowerCase() === key;
  });

/** Native ETH path: a lowercase `0x`, 40 hex digits in any case, and exactly `@1`. `0X` is not bound. */
const NATIVE_ETH_PATH = /^(0x[0-9a-fA-F]{40})@1$/;

/**
 * Native ETH, `ethereum:<recipient>@1`. The chain id is part of the type, and there is no contract or function.
 * The shape is checked on the raw text, not on `URL` parts: the path must be exactly `<0x address>@1`, so a function
 * (`/transfer`), a leading slash, `;` parameters, an ENS name, a percent-encoded character, and any other chain are not bound.
 * An `address` query key is not bound either. The recipient is the path, and a wallet might read that key as the recipient.
 */
const parseNativeEth = (path: string, query: string): { type: DestinationType; address: string } | undefined => {
  const match = NATIVE_ETH_PATH.exec(path);
  if (match === null) return undefined;
  if (hasQueryKey(query, 'address')) return undefined;
  return { type: DestinationType.EthEthereum, address: match[1]! };
};

/**
 * `ethereum:` is either a native transfer or an ERC-681 token transfer. The two are told apart by the raw path:
 * a path of exactly `<0x address>@1` is native and is decided there, native or not bound, and never reaches the token parser.
 */
const parseEthereum = (text: string, uri: URL): { type: DestinationType; address: string } | undefined => {
  const { path, query } = splitRaw(text);
  return NATIVE_ETH_PATH.test(path) ? parseNativeEth(path, query) : parseEip681(uri);
};

const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/**
 * Solana Pay transfer. `spl-token` selects one destination type, and a missing or unlisted mint is not bound.
 * The recipient is the base58 path, case-sensitive. A URL there is a transaction request, which is not bound.
 */
const parseSolanaPay = (uri: URL): { type: DestinationType; address: string } | undefined => {
  // The path is the recipient and nothing else. `solana:/<addr>` is not the documented shape.
  const address = uri.pathname;
  if (!SOLANA_ADDRESS.test(address)) return undefined;
  const mint = parseQueryString(uri.search).get('spl-token');
  if (mint === undefined) return undefined;
  const type = solanaTokenType(mint);
  if (type === undefined) return undefined;
  return { type, address };
};

const TRON_ADDRESS = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;

/**
 * Tron transfer. `token` selects one destination type, and a missing or unlisted contract is not bound.
 * The recipient is the base58 path, case-sensitive. A missing `token` is a native TRX request, which is not bound.
 */
const parseTron = (uri: URL): { type: DestinationType; address: string } | undefined => {
  // The path is the recipient and nothing else. `tron:/<addr>` is not the documented shape.
  const address = uri.pathname;
  if (!TRON_ADDRESS.test(address)) return undefined;
  const contract = parseQueryString(uri.search).get('token');
  if (contract === undefined) return undefined;
  const type = tronTokenType(contract);
  if (type === undefined) return undefined;
  return { type, address };
};

const TON_ADDRESS = /^[A-Za-z0-9_-]{48}$/;
const TON_TRANSFER_PREFIX = '//transfer/';

/**
 * TON jetton transfer, `ton://transfer/<recipient>?jetton=<master>`. `jetton` selects one destination type,
 * and a missing or unlisted master is not bound. A missing `jetton` is a native Toncoin transfer, which is not bound.
 * The recipient is a 48-character base64url path, case-sensitive and matched as the exact string.
 * The shape is checked on the raw text, not on `URL` parts. `URL` reads userinfo, a port, and `..` segments
 * that a wallet may read differently, so anything but exactly `//transfer/<recipient>` is not bound.
 */
const parseTon = (text: string, uri: URL): { type: DestinationType; address: string } | undefined => {
  const { path } = splitRaw(text);
  if (!path.startsWith(TON_TRANSFER_PREFIX)) return undefined;
  const address = path.slice(TON_TRANSFER_PREFIX.length);
  if (!TON_ADDRESS.test(address)) return undefined;
  const master = parseQueryString(uri.search).get('jetton');
  if (master === undefined) return undefined;
  const type = tonTokenType(master);
  if (type === undefined) return undefined;
  return { type, address };
};

const parseQueryString = (query: string): Map<string, string> => {
  const result = new Map<string, string>();
  const trimmed = query.replace(/^\?/, '');
  if (!trimmed) return result;
  for (const part of trimmed.split('&')) {
    if (!part) continue;
    const idx = part.indexOf('=');
    const rawKey = idx === -1 ? part : part.substring(0, idx);
    const rawValue = idx === -1 ? '' : part.substring(idx + 1);
    if (!rawKey) continue;
    try {
      const key = decodeURIComponent(rawKey).toLowerCase();
      const value = decodeURIComponent(rawValue);
      if (!result.has(key)) result.set(key, value);
    } catch {
      // skip malformed parameter
    }
  }
  return result;
};

export class QRParser {
  readonly destinations: QrDestination[] = [];
  onChainEncryptionText?: string;
  onChainEncryptionSecret?: string;
  /**
   * Destination types this scan may decrypt.
   * Native ETH, `ethereum:<address>@1`, sets `eth_ethereum`.
   * ERC-681 sets one type from the chain id and token contract.
   * Solana Pay sets one type from the `spl-token` mint.
   * `tron:` sets one type from the `token` contract.
   * `ton://transfer` sets one type from the `jetton` master.
   * Bitcoin sets `bitcoin_address`.
   */
  expectedSecretKeyTypes?: readonly DestinationType[];
  /** A payable instruction this SDK cannot bind to a decrypted destination. */
  hasUnverifiableInstruction = false;

  constructor(qrText: string) {
    const text = normalizeQrText(qrText);

    const uri = tryParseUrl(text);
    if (!uri) {
      this.destinations.push({ value: text, type: detectDestinationType(text) });
      return;
    }

    const scheme = uri.protocol.replace(/:$/, '').toLowerCase();
    if (scheme === 'ethereum' || scheme === 'solana' || scheme === 'tron' || scheme === 'ton') {
      const transfer =
        scheme === 'ton'
          ? parseTon(text, uri)
          : scheme === 'ethereum'
            ? parseEthereum(text, uri)
            : { solana: parseSolanaPay, tron: parseTron }[scheme](uri);
      if (transfer !== undefined) {
        this.destinations.push({ value: transfer.address, type: transfer.type, secretKey: true });
        this.expectedSecretKeyTypes = [transfer.type];
        const queryParams = parseQueryString(uri.search);
        this.onChainEncryptionText = queryParams.get('branta_id');
        this.onChainEncryptionSecret = queryParams.get('branta_secret');
      } else {
        // Not a transfer this SDK can bind. Keep the raw text so it is `unknown`.
        this.destinations.push({ value: text });
      }
      return;
    }

    if (scheme === 'bitcoin' || scheme === 'lightning') {
      const dest = getDestination(text);
      if (dest !== undefined) {
        const destType = getDestinationType(text);
        this.destinations.push({
          value: dest,
          type: destType,
          secretKey: destType === DestinationType.BitcoinAddress,
        });
        if (dest !== '' && destType !== DestinationType.BitcoinAddress && getDerivedKeyType(dest) === undefined) {
          this.hasUnverifiableInstruction = true;
        }
      }

      const queryParams = parseQueryString(uri.search);
      this.onChainEncryptionText = queryParams.get('branta_id');
      this.onChainEncryptionSecret = queryParams.get('branta_secret');

      const addBindable = (value: string | undefined, type: DestinationType | undefined, onChain: boolean) => {
        if (value === undefined) return;
        if (value !== '' && !onChain && getDerivedKeyType(value) === undefined) {
          this.hasUnverifiableInstruction = true;
          return;
        }
        this.destinations.push({ value, type, secretKey: onChain });
      };

      addBindable(queryParams.get('lightning'), detectDestinationType(queryParams.get('lightning') ?? ''), false);
      addBindable(queryParams.get('ark'), detectDestinationType(queryParams.get('ark') ?? ''), false);
      addBindable(queryParams.get('silent_payment'), detectDestinationType(queryParams.get('silent_payment') ?? ''), false);
      addBindable(queryParams.get('bc'), DestinationType.BitcoinAddress, true);
      addBindable(queryParams.get('tb'), DestinationType.BitcoinAddress, true);
      addBindable(queryParams.get('sp'), detectDestinationType(queryParams.get('sp') ?? ''), false);
      addBindable(queryParams.get('lno'), detectDestinationType(queryParams.get('lno') ?? ''), false);
      addBindable(queryParams.get('bolt12'), detectDestinationType(queryParams.get('bolt12') ?? ''), false);
      if (queryParams.get('pay') !== undefined) this.hasUnverifiableInstruction = true;

      if (this.destinations.some((d) => d.secretKey)) {
        this.expectedSecretKeyTypes = [DestinationType.BitcoinAddress];
      }
      return;
    }

    this.destinations.push({ value: text });
  }

  get destination(): string | undefined {
    return this.destinations[0]?.value;
  }

  get destinationType(): DestinationType | undefined {
    return this.destinations[0]?.type;
  }

  hasBrantaParams(): boolean {
    return this.onChainEncryptionText !== undefined && this.onChainEncryptionSecret !== undefined;
  }
}

export { detectDestinationType };
