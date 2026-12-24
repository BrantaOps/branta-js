import type { BrantaCryptoProvider } from '../classes/brantaCryptoProvider.js';
import { BrantaApiOptions } from '../classes/brantaApiOptions.js';
import { BrantaEnvironment, BrantaEnvironmentUrls } from '../enums/brantaEnvironment.js';
import { DestinationType } from '../enums/destinationType.js';

type Bytes = Uint8Array<ArrayBuffer>;

const resolveSubtle = (crypto?: BrantaCryptoProvider): SubtleCrypto => {
  const c = crypto ?? (globalThis as { crypto?: Pick<Crypto, 'subtle'> }).crypto;
  if (!c?.subtle) {
    throw new Error('Web Crypto API is not available. Pass a crypto provider via BrantaServiceOptions or see README for setup instructions.');
  }
  return c.subtle;
};

export function getUrl(environment: BrantaEnvironment): string {
  const url = BrantaEnvironmentUrls[environment];
  if (!url) throw new Error(`No URL defined for ${environment}`);
  return url;
}

export function getBaseUrl(defaultOptions: BrantaApiOptions | undefined, overrideOptions: BrantaApiOptions | undefined): string {
  const environment = overrideOptions?.environment ?? defaultOptions?.environment;
  if (!environment) throw new Error('Branta: environment is a required option.');
  return getUrl(environment);
}

export function getApiKey(defaultOptions: BrantaApiOptions | undefined, overrideOptions: BrantaApiOptions | undefined): string | undefined {
  return overrideOptions?.apiKey ?? defaultOptions?.apiKey;
}

// Keys are issued as <prefix><64 hex>. The prefix names the environment that issued the key. Keys issued before
// prefixes existed have none, and are not checked.
const API_KEY_PREFIXES: ReadonlyArray<readonly [string, BrantaEnvironment]> = [
  ['branta_live_', BrantaEnvironment.Production],
  ['branta_staging_', BrantaEnvironment.Staging],
  ['branta_dev_', BrantaEnvironment.Localhost],
];

/** The environment a key was issued for, or undefined for a key with no recognized prefix. */
export function getApiKeyEnvironment(apiKey: string): BrantaEnvironment | undefined {
  return API_KEY_PREFIXES.find(([prefix]) => apiKey.startsWith(prefix))?.[1];
}

/** False only when the key carries a prefix for a different environment. A key with no known prefix passes. */
export function apiKeyMatchesEnvironment(apiKey: string, environment: BrantaEnvironment): boolean {
  const keyEnvironment = getApiKeyEnvironment(apiKey);
  return keyEnvironment === undefined || keyEnvironment === environment;
}

export function getHmacSecret(defaultOptions: BrantaApiOptions | undefined, overrideOptions: BrantaApiOptions | undefined): string | undefined {
  return overrideOptions?.hmacSecret ?? defaultOptions?.hmacSecret;
}

export function isBolt11(value: string): boolean {
  const lower = value.toLowerCase();
  return lower.startsWith('lnbc') || lower.startsWith('lntb') || lower.startsWith('lnbcrt');
}

export function isArk(value: string): boolean {
  const lower = value.toLowerCase();
  return lower.startsWith('ark1') || lower.startsWith('tark1');
}

export function isSilentPayment(value: string): boolean {
  const lower = value.toLowerCase();
  return lower.startsWith('sp1') || lower.startsWith('tsp1');
}

// One of the five Spark network prefixes, then only Bech32 characters. Letter case is ignored. Checksum and signature
// are the wallet's job, so they are not checked here.
const SPARK_INVOICE = /^spark(?:rt|t|s|l)?1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]+$/i;

// A Spark address is 68 to 70 characters and has no signature. The shortest signed invoice is well over 150.
const SPARK_INVOICE_MIN_LENGTH = 101;

/** A signed Spark invoice (sats or a Spark token). A Spark address, which is only an identity key, is not one. */
export function isSparkInvoice(value: string): boolean {
  return value.length >= SPARK_INVOICE_MIN_LENGTH && SPARK_INVOICE.test(value);
}

// `lno1` and then only Bech32 characters. An offer has no checksum, so nothing else is checked here.
const BOLT12_OFFER = /^lno1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]+$/i;

// A `+` between two characters joins the parts of a split offer, along with any whitespace after it.
const BOLT12_JOIN = /(?<=[^+ \t\r\n])\+[ \t\r\n]*(?=[^+ \t\r\n])/g;

/** The offer with its `+` joins removed, in the case it was written. Undefined when the value is not an offer. */
export function joinBolt12Offer(value: string): string | undefined {
  if (value !== value.toLowerCase() && value !== value.toUpperCase()) return undefined;
  const joined = value.replace(BOLT12_JOIN, '');
  return BOLT12_OFFER.test(joined) ? joined : undefined;
}

export function isBolt12(value: string): boolean {
  return joinBolt12Offer(value) !== undefined;
}

/** The form of a derived-key value that is encrypted: lowercased, and for a BOLT12 offer, joined first. */
export function normalizeDerivedKeyValue(value: string): string {
  return (joinBolt12Offer(value) ?? value).toLowerCase();
}

/** bolt11, BOLT12 offers, Ark, silent payments, and Spark invoices encrypt with a key derived from the value. */
export function getDerivedKeyType(value: string): DestinationType | undefined {
  if (isBolt11(value)) return DestinationType.Bolt11;
  if (isBolt12(value)) return DestinationType.Bolt12;
  if (isArk(value)) return DestinationType.ArkAddress;
  if (isSilentPayment(value)) return DestinationType.SilentPayment;
  if (isSparkInvoice(value)) return DestinationType.SparkInvoice;
  return undefined;
}

export async function toNormalizedHash(value: string, crypto?: BrantaCryptoProvider): Promise<string> {
  const normalized = value.toLowerCase();
  const bytes = new TextEncoder().encode(normalized) as Bytes;
  const hash = new Uint8Array(await resolveSubtle(crypto).digest('SHA-256', bytes));
  let hex = '';
  for (let i = 0; i < hash.length; i++) {
    hex += hash[i]!.toString(16).padStart(2, '0').toUpperCase();
  }
  return hex;
}

export function toUrlFragment(keys: Record<string, string>): string {
  const entries = Object.entries(keys);
  if (entries.length === 0) return '';
  const fragments = entries.map(([k, v]) => `k-${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
  return '#' + fragments.join('&');
}
