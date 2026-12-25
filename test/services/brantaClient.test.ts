import { describe, expect, jest, test } from '@jest/globals';
import { readFileSync } from 'node:fs';

import { BrantaApiOptions } from '../../src/classes/brantaApiOptions.js';
import { BrantaEnvironment } from '../../src/enums/brantaEnvironment.js';
import { BrantaPaymentException, BrantaPaymentExceptionReason } from '../../src/exceptions/brantaPaymentException.js';
import { IncompleteError } from '../../src/exceptions/incompleteError.js';
import { VerifyStatus } from '../../src/models/verifyResult.js';
import { BrantaClient, HTTP_TIMEOUT_MS } from '../../src/services/brantaClient.js';
import { BrantaService } from '../../src/services/brantaService.js';
import { SDK_VERSION } from '../../src/services/sdkVersion.js';

// Matches BrantaEnvironment.Localhost's mapped URL.
const SameOrigin = 'http://localhost:3000';
const OtherOrigin = 'https://attacker.example';

const options: BrantaApiOptions = {
  environment: BrantaEnvironment.Localhost,
  apiKey: 'test-key',
};

const destinations = [{ value: 'test-destination' }];

const clientWithResponse = (body: unknown): BrantaClient => {
  const fakeFetch = jest.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify(body),
  })) as unknown as typeof fetch;
  return new BrantaClient(options, fakeFetch);
};

const clientWithStatus = (status: number, body = ''): BrantaClient => {
  const fakeFetch = jest.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => body,
  })) as unknown as typeof fetch;
  return new BrantaClient(options, fakeFetch);
};

describe('BrantaClient.getPayments logo url validation', () => {
  test('checks every payment logo url, not just the first', async () => {
    const client = clientWithResponse([
      { destinations },
      { destinations, platform_logo_url: `${OtherOrigin}/logo.png` },
    ]);

    await expect(client.getPayments('value')).rejects.toThrow(BrantaPaymentException);
  });

  test('catches mismatched platformLogoLightUrl', async () => {
    const client = clientWithResponse([{ destinations, platform_logo_light_url: `${OtherOrigin}/logo-light.png` }]);

    await expect(client.getPayments('value')).rejects.toThrow(/platformLogoLightUrl/);
  });

  test('catches mismatched parentPlatform.logoUrl', async () => {
    const client = clientWithResponse([{ destinations, parent_platform: { logo_url: `${OtherOrigin}/logo.png` } }]);

    await expect(client.getPayments('value')).rejects.toThrow(/parentPlatform\.logoUrl/);
  });

  test('catches mismatched parentPlatform.logoLightUrl', async () => {
    const client = clientWithResponse([
      { destinations, parent_platform: { logo_light_url: `${OtherOrigin}/logo-light.png` } },
    ]);

    await expect(client.getPayments('value')).rejects.toThrow(/parentPlatform\.logoLightUrl/);
  });

  test('catches mismatched brand.logoLightUrl', async () => {
    const client = clientWithResponse([
      { destinations, brand: { logo_light_url: `${OtherOrigin}/logo-light.png` } },
    ]);

    await expect(client.getPayments('value')).rejects.toThrow(/brand\.logoLightUrl/);
  });

  test('catches mismatched brand.logoUrl', async () => {
    const client = clientWithResponse([{ destinations, brand: { logo_url: `${OtherOrigin}/logo.png` } }]);

    await expect(client.getPayments('value')).rejects.toThrow(/brand\.logoUrl/);
  });

  test('does not throw when all logo fields are same-origin or absent', async () => {
    const client = clientWithResponse([
      {
        destinations,
        platform_logo_url: `${SameOrigin}/a.png`,
        platform_logo_light_url: `${SameOrigin}/b.png`,
        parent_platform: { logo_url: `${SameOrigin}/c.png`, logo_light_url: `${SameOrigin}/d.png` },
        brand: { logo_url: `${SameOrigin}/e.png` },
      },
      { destinations },
    ]);

    const payments = await client.getPayments('value');
    expect(payments).toHaveLength(2);
  });
});

describe('BrantaClient.getPayments HTTP errors', () => {
  test('404 returns an empty list', async () => {
    const client = clientWithStatus(404);

    await expect(client.getPayments('value')).resolves.toEqual([]);
  });

  test.each([429, 500, 502, 503, 504])('%s throws IncompleteError', async (status) => {
    const client = clientWithStatus(status);

    await expect(client.getPayments('value')).rejects.toBeInstanceOf(IncompleteError);
  });

  test('network failure throws IncompleteError', async () => {
    const fakeFetch = jest.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    const client = new BrantaClient(options, fakeFetch);

    await expect(client.getPayments('value')).rejects.toBeInstanceOf(IncompleteError);
  });

  test('AbortError is not wrapped as IncompleteError', async () => {
    const abort = new Error('aborted');
    abort.name = 'AbortError';
    const fakeFetch = jest.fn(async () => {
      throw abort;
    }) as unknown as typeof fetch;
    const client = new BrantaClient(options, fakeFetch);

    await expect(client.getPayments('value')).rejects.toBe(abort);
  });

  test('default HTTP timeout is 30s', () => {
    expect(HTTP_TIMEOUT_MS).toBe(30_000);
  });

  test.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY, 2_147_483_648])('rejects an unusable timeout: %s', (timeoutMs) => {
    expect(() => new BrantaClient(options, undefined, undefined, timeoutMs)).toThrow(/timeoutMs must be/);
  });

  test('accepts the smallest and largest timeouts', () => {
    expect(() => new BrantaClient(options, undefined, undefined, 1)).not.toThrow();
    expect(() => new BrantaClient(options, undefined, undefined, 2_147_483_647)).not.toThrow();
  });

  test('SDK timeout on GET is IncompleteError', async () => {
    const fakeFetch = jest.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }) as unknown as typeof fetch;
    const client = new BrantaClient(options, fakeFetch, undefined, 20);

    await expect(client.getPayments('value')).rejects.toMatchObject({
      name: 'IncompleteError',
      message: 'Timeout',
    });
  });

  test('caller abort on GET stays AbortError', async () => {
    const controller = new AbortController();
    const fakeFetch = jest.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }) as unknown as typeof fetch;
    const client = new BrantaClient(options, fakeFetch, undefined, 60_000);
    queueMicrotask(() => controller.abort());

    await expect(client.getPayments('value', undefined, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});

const fetchReturningText = (text: string): typeof fetch =>
  jest.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => text,
  })) as unknown as typeof fetch;

describe('BrantaClient.getPayments malformed body', () => {
  test.each(['not json', '<html>502 Bad Gateway</html>', '[{"a":'])(
    'a body that is not JSON throws IncompleteError: %s',
    async (text) => {
      const client = new BrantaClient(options, fetchReturningText(text));

      await expect(client.getPayments('value')).rejects.toBeInstanceOf(IncompleteError);
    },
  );

  test('a row that cannot be read throws IncompleteError', async () => {
    const client = new BrantaClient(options, fetchReturningText('[null]'));

    await expect(client.getPayments('value')).rejects.toBeInstanceOf(IncompleteError);
  });

  test.each(['{}', 'null', '"text"', '42'])('valid JSON that is not a list is an empty result: %s', async (text) => {
    const client = new BrantaClient(options, fetchReturningText(text));

    await expect(client.getPayments('value')).resolves.toEqual([]);
  });

  test('a logo on the wrong origin still throws, not incomplete', async () => {
    const client = clientWithResponse([{ destinations, platform_logo_url: `${OtherOrigin}/logo.png` }]);

    await expect(client.getPayments('value')).rejects.toThrow(BrantaPaymentException);
  });

  test('verify returns incomplete with a verifyUrl, and does not throw', async () => {
    const service = new BrantaService({
      environment: BrantaEnvironment.Localhost,
      fetchImpl: fetchReturningText('<html>'),
    });

    const result = await service.verify(
      'bitcoin:bc1qgw3dzmhnyvcswc9r0v0z0ajtp8ulm4nuyeahwr?branta_id=abc&branta_secret=def',
    );

    expect(result.status).toBe(VerifyStatus.Incomplete);
    expect(result.verifyUrl).toBe(`${SameOrigin}/v2/verify/abc`);
  });
});

describe('BrantaClient.postPayment HTTP errors', () => {
  const payment = { destinations: [{ value: 'test-destination' }] };

  test('401 throws Unauthorized', async () => {
    const client = clientWithStatus(401);

    await expect(client.postPayment(payment)).rejects.toMatchObject({
      name: 'BrantaPaymentException',
      message: 'Unauthorized',
    });
  });

  test('500 throws InternalServerError', async () => {
    const client = clientWithStatus(500);

    await expect(client.postPayment(payment)).rejects.toMatchObject({
      name: 'BrantaPaymentException',
      message: 'InternalServerError',
    });
  });

  test('SDK timeout on POST aborts the request', async () => {
    const fakeFetch = jest.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }) as unknown as typeof fetch;
    const client = new BrantaClient(options, fakeFetch, undefined, 20);

    await expect(client.postPayment(payment)).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('X-Branta-SDK header', () => {
  const payment = { destinations: [{ value: 'test-destination' }] };
  const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };

  const capturingFetch = (): { fetchImpl: typeof fetch; calls: Array<{ url: string; init: RequestInit }> } => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return { ok: true, status: 200, text: async () => '[]' };
    }) as unknown as typeof fetch;
    return { fetchImpl, calls };
  };

  const headerNames = (init: RequestInit): string[] => Object.keys(init.headers as Record<string, string>).map((h) => h.toLowerCase());

  test('SDK_VERSION matches the package.json version', () => {
    expect(SDK_VERSION).toBe(manifest.version);
    expect(SDK_VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });

  test('POST carries js/<manifest version>', async () => {
    const { fetchImpl, calls } = capturingFetch();
    await new BrantaClient(options, fetchImpl).postPayment(payment);

    expect(calls).toHaveLength(1);
    expect(calls[0]!.init.method).toBe('POST');
    expect((calls[0]!.init.headers as Record<string, string>)['X-Branta-SDK']).toBe(`js/${manifest.version}`);
  });

  test('POST header is not part of the body or the HMAC input', async () => {
    const withHmac = { ...options, hmacSecret: 'secret' };
    const { fetchImpl, calls } = capturingFetch();
    await new BrantaClient(withHmac, fetchImpl).postPayment(payment);

    expect(String(calls[0]!.init.body)).not.toContain('X-Branta-SDK');
    expect(String(calls[0]!.init.body)).not.toContain('js/');
    expect(headerNames(calls[0]!.init)).toContain('x-hmac-signature');
  });

  test('GET lookups do not carry it', async () => {
    const { fetchImpl, calls } = capturingFetch();
    await new BrantaClient(options, fetchImpl).getPayments('value');

    expect(calls[0]!.init.method).toBe('GET');
    expect(headerNames(calls[0]!.init)).not.toContain('x-branta-sdk');
  });

  test('api-key health-check GET does not carry it', async () => {
    const { fetchImpl, calls } = capturingFetch();
    await new BrantaClient(options, fetchImpl).isApiKeyValid();

    expect(calls[0]!.init.method).toBe('GET');
    expect(headerNames(calls[0]!.init)).not.toContain('x-branta-sdk');
  });
});

describe('POST body brand', () => {
  const capture = (): { fetchImpl: typeof fetch; bodies: Record<string, unknown>[] } => {
    const bodies: Record<string, unknown>[] = [];
    const fetchImpl = jest.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return { ok: true, status: 200, text: async () => '[]' };
    }) as unknown as typeof fetch;
    return { fetchImpl, bodies };
  };

  test('sends brand and never child_platform', async () => {
    const { fetchImpl, bodies } = capture();
    const client = new BrantaClient(options, fetchImpl);
    const destinations = [{ value: 'test-destination' }];

    await client.postPayment({ destinations, brand: { name: 'Acme' } });

    expect(bodies).toHaveLength(1);
    expect(bodies[0]!['brand']).toEqual({ name: 'Acme' });
    expect(bodies[0]!).not.toHaveProperty('child_platform');
  });
});

describe('API key and environment', () => {
  const hex = 'b'.repeat(64);
  const payment = { destinations: [{ value: 'test-destination' }] };
  const clientFor = (
    environment: BrantaEnvironment,
    apiKey: string,
  ): { client: BrantaClient; fetchImpl: ReturnType<typeof jest.fn> } => {
    const fetchImpl = jest.fn(async () => ({ ok: true, status: 200, text: async () => '' }));
    return { client: new BrantaClient({ environment, apiKey }, fetchImpl as unknown as typeof fetch), fetchImpl };
  };

  test('postPayment_stagingKeyOnProduction_throwsWithReasonAndSendsNothing', async () => {
    const { client, fetchImpl } = clientFor(BrantaEnvironment.Production, `branta_staging_${hex}`);

    await expect(client.postPayment(payment)).rejects.toMatchObject({
      name: 'BrantaPaymentException',
      reason: BrantaPaymentExceptionReason.ApiKeyWrongEnvironment,
      message: expect.stringContaining('issued for Staging but the SDK is set to Production') as unknown,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test('postPayment_theErrorNeverContainsTheKey', async () => {
    const key = `branta_live_${hex}`;
    const { client } = clientFor(BrantaEnvironment.Staging, key);

    const error = (await client.postPayment(payment).catch((e: unknown) => e)) as BrantaPaymentException;

    expect(error).toBeInstanceOf(BrantaPaymentException);
    expect(error.message).not.toContain(hex);
  });

  test('postPayment_perCallEnvironmentOverride_isChecked', async () => {
    const { client, fetchImpl } = clientFor(BrantaEnvironment.Production, `branta_live_${hex}`);

    await expect(client.postPayment(payment, { environment: BrantaEnvironment.Staging })).rejects.toMatchObject({
      reason: BrantaPaymentExceptionReason.ApiKeyWrongEnvironment,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test('postPayment_matchingKeyAndKeyWithoutPrefix_aresent', async () => {
    for (const [environment, key] of [
      [BrantaEnvironment.Production, `branta_live_${hex}`],
      [BrantaEnvironment.Staging, `branta_staging_${hex}`],
      [BrantaEnvironment.Localhost, `branta_dev_${hex}`],
      [BrantaEnvironment.Production, hex],
    ] as const) {
      const { client, fetchImpl } = clientFor(environment, key);

      await client.postPayment(payment);

      expect(fetchImpl).toHaveBeenCalledTimes(1);
    }
  });

  test('isApiKeyValid_keyForAnotherEnvironment_isFalseWithoutARequest', async () => {
    const { client, fetchImpl } = clientFor(BrantaEnvironment.Production, `branta_staging_${hex}`);

    expect(await client.isApiKeyValid()).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test('isApiKeyValid_matchingKey_asksTheServer', async () => {
    const { client, fetchImpl } = clientFor(BrantaEnvironment.Production, `branta_live_${hex}`);

    expect(await client.isApiKeyValid()).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test('verifyLookup_doesNotNeedOrCheckAKey', async () => {
    const { client } = clientFor(BrantaEnvironment.Production, `branta_staging_${hex}`);

    await expect(client.getPayments('value')).resolves.toEqual([]);
  });
});

describe('BrantaService timeoutMs', () => {
  const neverAnswers = (): typeof fetch =>
    jest.fn((_url: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }) as unknown as typeof fetch;

  test('a short timeoutMs makes a stalled lookup incomplete', async () => {
    const service = new BrantaService({
      environment: BrantaEnvironment.Localhost,
      fetchImpl: neverAnswers(),
      timeoutMs: 20,
    });

    const result = await service.verify('lnbc100n1ptest');

    expect(result.status).toBe(VerifyStatus.Incomplete);
  });

  test('a bad timeoutMs is rejected when the service is created', () => {
    expect(() => new BrantaService({ environment: BrantaEnvironment.Localhost, timeoutMs: 0 })).toThrow(/timeoutMs must be/);
  });
});

describe('BrantaClient response body', () => {
  const address = 'sp1qqgste7k9hx0qftg6qmwlkqtwuy6cycyavzmzj85c6qdfhjdpdjtdgqjuexzk6murw56suy3e0rd2cgqvycxttddwsvgxe2usfpxumr70xc9pkqwv';

  // Like fetch: the headers arrive, then the body fails or never finishes. Aborting the request errors the body.
  const fetchWithBody = (start: (body: ReadableStreamDefaultController<Uint8Array>) => void): typeof fetch =>
    jest.fn(async (_url: string, init: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          init.signal?.addEventListener('abort', () => {
            const err = new Error('This operation was aborted');
            err.name = 'AbortError';
            controller.error(err);
          });
          start(controller);
        },
      });
      return new Response(body, { status: 200 });
    }) as unknown as typeof fetch;

  const dropped = fetchWithBody((body) => body.error(new TypeError('terminated')));
  const stalled = fetchWithBody(() => {});
  const service = (fetchImpl: typeof fetch) =>
    new BrantaService({ environment: BrantaEnvironment.Localhost, fetchImpl, timeoutMs: 20 });

  test('verify is incomplete when the connection drops during the body', async () => {
    await expect(service(dropped).verify(address)).resolves.toMatchObject({ status: VerifyStatus.Incomplete });
  });

  test('verify is incomplete when the body stalls past the timeout', async () => {
    await expect(service(stalled).verify(address)).resolves.toMatchObject({ status: VerifyStatus.Incomplete });
  });

  test('caller abort during the body stays AbortError', async () => {
    const caller = new AbortController();
    const lookup = new BrantaClient(options, stalled, undefined, 1000).getPayments('value', undefined, caller.signal);
    setTimeout(() => caller.abort(), 5);

    await expect(lookup).rejects.toMatchObject({ name: 'AbortError' });
  });

  test('SDK timeout during a POST body throws', async () => {
    const client = new BrantaClient(options, stalled, undefined, 20);

    await expect(client.postPayment({ destinations: [] } as never)).rejects.toMatchObject({ name: 'AbortError' });
  });

  test('the health check does not wait for a body', async () => {
    await expect(new BrantaClient(options, stalled, undefined, 1000).isApiKeyValid()).resolves.toBe(true);
  });
});
