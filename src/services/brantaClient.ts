import type { BrantaCryptoProvider } from '../classes/brantaCryptoProvider.js';
import { BrantaApiOptions } from '../classes/brantaApiOptions.js';
import { BrantaPaymentException, BrantaPaymentExceptionReason } from '../exceptions/brantaPaymentException.js';
import { IncompleteError } from '../exceptions/incompleteError.js';
import { apiKeyMatchesEnvironment, getApiKey, getApiKeyEnvironment, getBaseUrl, getHmacSecret } from '../extensions/brantaExtensions.js';
import { IBrantaClient } from '../interfaces/iBrantaClient.js';
import { Payment } from '../models/payment.js';
import { SDK_HEADER_VALUE } from './sdkVersion.js';
import { paymentFromApi, paymentToApi } from './serialization.js';

type Bytes = Uint8Array<ArrayBuffer>;

const resolveSubtle = (crypto?: BrantaCryptoProvider): SubtleCrypto => {
  const c = crypto ?? (globalThis as { crypto?: Pick<Crypto, 'subtle'> }).crypto;
  if (!c?.subtle) {
    throw new Error('Web Crypto API is not available. Pass a crypto provider via BrantaServiceOptions or see README for setup instructions.');
  }
  return c.subtle;
};

const utf8Bytes = (text: string): Bytes => new TextEncoder().encode(text);

const hmacSha256Hex = async (keyBytes: Bytes, messageBytes: Bytes, crypto?: BrantaCryptoProvider): Promise<string> => {
  const subtle = resolveSubtle(crypto);
  const key = await subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = new Uint8Array(await subtle.sign('HMAC', key, messageBytes));
  let hex = '';
  for (let i = 0; i < signature.length; i++) hex += signature[i]!.toString(16).padStart(2, '0');
  return hex;
};

type FetchImpl = typeof fetch;

/** Default wall-clock timeout for every HTTP call (GET, POST, health-check). */
export const HTTP_TIMEOUT_MS = 30_000;

// setTimeout runs a longer delay immediately, which would time every call out at once.
const MAX_TIMEOUT_MS = 2_147_483_647;

export class BrantaClient implements IBrantaClient {
  private readonly defaultOptions?: BrantaApiOptions;
  private readonly fetchImpl: FetchImpl;
  private readonly crypto?: BrantaCryptoProvider;
  private readonly timeoutMs: number;

  constructor(
    defaultOptions?: BrantaApiOptions,
    fetchImpl?: FetchImpl,
    crypto?: BrantaCryptoProvider,
    timeoutMs: number = HTTP_TIMEOUT_MS,
  ) {
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > MAX_TIMEOUT_MS) {
      throw new Error(`Branta: timeoutMs must be a number of milliseconds from 1 to ${MAX_TIMEOUT_MS}.`);
    }
    if (defaultOptions !== undefined) this.defaultOptions = defaultOptions;
    this.fetchImpl = fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.crypto = crypto;
    this.timeoutMs = timeoutMs;
  }

  async getPayments(destinationValue: string, options?: BrantaApiOptions, signal?: AbortSignal): Promise<Payment[]> {
    const baseUrl = this.resolveBaseUrl(options);
    const headers = this.buildHeaders(options, false);

    const { response, text } = await this.fetchWithTimeout(
      `${baseUrl}/v2/payments/${encodeURIComponent(destinationValue)}`,
      { method: 'GET', headers },
      signal,
      { mapTimeoutToIncomplete: true, readBody: true },
    );

    if (response.status === 404) return [];
    if (!response.ok) throw new IncompleteError(this.statusText(response.status));

    if (text.length === 0) return [];

    let payments: Payment[];
    try {
      const parsed = JSON.parse(text) as unknown;
      const rawList = Array.isArray(parsed) ? (parsed as Record<string, unknown>[]) : [];
      payments = rawList.map(paymentFromApi);
    } catch {
      // Not JSON, or a row that cannot be read. The lookup did not finish.
      throw new IncompleteError('Malformed response body');
    }

    this.verifyLogoUrls(baseUrl, payments);

    return payments;
  }

  async postPayment(payment: Payment, options?: BrantaApiOptions, signal?: AbortSignal): Promise<Payment | undefined> {
    const baseUrl = this.resolveBaseUrl(options);
    const headers = this.buildHeaders(options, true);
    headers['Content-Type'] = 'application/json';
    headers['X-Branta-SDK'] = SDK_HEADER_VALUE;

    const json = JSON.stringify(paymentToApi(payment));

    await this.applyHmacHeaders(headers, baseUrl, json, options);

    const { response, text } = await this.fetchWithTimeout(
      `${baseUrl}/v2/payments`,
      { method: 'POST', headers, body: json },
      signal,
      { mapTimeoutToIncomplete: false, readBody: true },
    );

    if (!response.ok) {
      throw new BrantaPaymentException(this.statusText(response.status));
    }

    if (text.length === 0) return undefined;

    const parsed = JSON.parse(text) as Record<string, unknown>;
    return paymentFromApi(parsed);
  }

  async isApiKeyValid(options?: BrantaApiOptions, signal?: AbortSignal): Promise<boolean> {
    const baseUrl = this.resolveBaseUrl(options);
    // A key issued for another environment is not valid here. Skip the request.
    if (this.wrongEnvironmentMessage(options) !== undefined) return false;
    const headers = this.buildHeaders(options, true);

    const { response } = await this.fetchWithTimeout(
      `${baseUrl}/v2/api-keys/health-check`,
      { method: 'GET', headers },
      signal,
      { mapTimeoutToIncomplete: false, readBody: false },
    );

    return response.ok;
  }

  /**
   * Runs fetch, and reads a successful body if asked, under one 30s wall clock. Caller abort stays AbortError.
   * SDK timeout maps to IncompleteError on GET (verify) only.
   */
  private async fetchWithTimeout(
    url: string,
    init: RequestInit,
    callerSignal: AbortSignal | undefined,
    opts: { mapTimeoutToIncomplete: boolean; readBody: boolean },
  ): Promise<{ response: Response; text: string }> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);

    const onCallerAbort = (): void => {
      controller.abort();
    };
    if (callerSignal !== undefined) {
      if (callerSignal.aborted) controller.abort();
      else callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }

    try {
      const response = await this.fetchImpl(url, { ...init, signal: controller.signal });
      // fetch resolves at the headers. The body can still stall or drop.
      const text = opts.readBody && response.ok ? await response.text() : '';
      return { response, text };
    } catch (err) {
      if (timedOut) {
        if (opts.mapTimeoutToIncomplete) throw new IncompleteError('Timeout');
        throw err instanceof Error ? err : new Error(String(err));
      }
      if (err instanceof Error && err.name === 'AbortError') throw err;
      const message = err instanceof Error ? err.message : String(err);
      if (opts.mapTimeoutToIncomplete) throw new IncompleteError(message);
      throw err instanceof Error ? err : new Error(message);
    } finally {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onCallerAbort);
    }
  }

  private resolveBaseUrl(options: BrantaApiOptions | undefined): string {
    return getBaseUrl(this.defaultOptions, options);
  }

  /** Why the API key cannot be used in the configured environment, or undefined if it can (or there is no key). */
  private wrongEnvironmentMessage(options: BrantaApiOptions | undefined): string | undefined {
    const apiKey = getApiKey(this.defaultOptions, options);
    const environment = options?.environment ?? this.defaultOptions?.environment;
    if (apiKey === undefined || environment === undefined || apiKeyMatchesEnvironment(apiKey, environment)) {
      return undefined;
    }
    return `This API key was issued for ${getApiKeyEnvironment(apiKey)} but the SDK is set to ${environment}. Use a ${environment} key, or change the environment.`;
  }

  private buildHeaders(options: BrantaApiOptions | undefined, requireApiKey: boolean): Record<string, string> {
    const headers: Record<string, string> = {};
    if (requireApiKey) {
      const apiKey = getApiKey(this.defaultOptions, options);
      if (apiKey === undefined) throw new BrantaPaymentException('Unauthorized');
      const wrongEnvironment = this.wrongEnvironmentMessage(options);
      if (wrongEnvironment !== undefined) {
        throw new BrantaPaymentException(wrongEnvironment, BrantaPaymentExceptionReason.ApiKeyWrongEnvironment);
      }
      headers['Authorization'] = `Bearer ${apiKey}`;
    }
    return headers;
  }

  private async applyHmacHeaders(headers: Record<string, string>, baseUrl: string, json: string, options: BrantaApiOptions | undefined): Promise<void> {
    const hmacSecret = getHmacSecret(this.defaultOptions, options);
    if (hmacSecret === undefined) return;

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const trimmedBase = baseUrl.replace(/\/+$/, '');
    const message = `POST|${trimmedBase}/v2/payments|${json}|${timestamp}`;
    const signature = await hmacSha256Hex(utf8Bytes(hmacSecret), utf8Bytes(message), this.crypto);

    headers['X-HMAC-Signature'] = signature;
    headers['X-HMAC-Timestamp'] = timestamp;
  }

  private verifyLogoUrls(baseUrl: string, payments: Payment[]): void {
    let baseOrigin: string;
    try {
      baseOrigin = new URL(baseUrl).origin;
    } catch {
      return;
    }

    const check = (logoUrl: string | undefined, fieldName: string): void => {
      if (!logoUrl) return;

      let logoOrigin: string;
      try {
        logoOrigin = new URL(logoUrl).origin;
      } catch {
        throw new BrantaPaymentException(`${fieldName} domain does not match the configured API domain`);
      }
      if (logoOrigin !== baseOrigin) {
        throw new BrantaPaymentException(`${fieldName} domain does not match the configured API domain`);
      }
    };

    for (const payment of payments) {
      check(payment.platformLogoUrl, 'platformLogoUrl');
      check(payment.platformLogoLightUrl, 'platformLogoLightUrl');
      check(payment.parentPlatform?.logoUrl, 'parentPlatform.logoUrl');
      check(payment.parentPlatform?.logoLightUrl, 'parentPlatform.logoLightUrl');
      check(payment.brand?.logoUrl, 'brand.logoUrl');
      check(payment.brand?.logoLightUrl, 'brand.logoLightUrl');
    }
  }

  private statusText(status: number): string {
    const map: Record<number, string> = {
      400: 'BadRequest',
      401: 'Unauthorized',
      403: 'Forbidden',
      404: 'NotFound',
      409: 'Conflict',
      422: 'UnprocessableEntity',
      429: 'TooManyRequests',
      500: 'InternalServerError',
      502: 'BadGateway',
      503: 'ServiceUnavailable',
      504: 'GatewayTimeout',
    };
    return map[status] ?? String(status);
  }
}
