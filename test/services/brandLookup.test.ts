import { describe, expect, jest, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { BrantaEnvironment } from '../../src/enums/brantaEnvironment.js';
import { VerifyStatus } from '../../src/models/verifyResult.js';
import { BrantaService } from '../../src/services/brantaService.js';

// Shared by every Branta SDK. Each case is the raw lookup body for a shared-key brand and what the
// wallet must be able to read after verify. A null expectation means the field is absent.
interface ExpectedPlatform {
  name: string;
  logoUrl: string | null;
  logoLightUrl: string | null;
}
interface BrandCase {
  name: string;
  uri: string;
  response: unknown;
  expected: {
    platform: string;
    platformLogoUrl: string | null;
    platformLogoLightUrl: string | null;
    parentPlatform: ExpectedPlatform | null;
  };
}

const cases = (
  JSON.parse(readFileSync(join(process.cwd(), 'test/fixtures/brand-lookups.json'), 'utf8')) as {
    cases: BrandCase[];
  }
).cases;

const serviceReturning = (body: unknown): BrantaService => {
  const fetchImpl = jest.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify(body),
  })) as unknown as typeof fetch;
  // Staging, so the logo urls in the fixture are the same origin as the API.
  return new BrantaService({ environment: BrantaEnvironment.Staging, fetchImpl });
};

describe('verify of a shared-key brand lookup', () => {
  test.each(cases.map((c) => [c.name, c] as const))('%s', async (_name, brandCase) => {
    const result = await serviceReturning(brandCase.response).verify(brandCase.uri);

    expect(result.status).toBe(VerifyStatus.Match);
    if (result.status !== VerifyStatus.Match) return;

    expect(result.payments).toHaveLength(1);
    const payment = result.payments[0]!;
    const expected = brandCase.expected;

    // The brand arrives as the main card, in the same fields as any platform.
    expect(payment.platform).toBe(expected.platform);
    expect(payment.platformLogoUrl).toBe(expected.platformLogoUrl ?? undefined);
    expect(payment.platformLogoLightUrl).toBe(expected.platformLogoLightUrl ?? undefined);

    if (expected.parentPlatform === null) {
      expect(payment.parentPlatform).toBeUndefined();
    } else {
      expect(payment.parentPlatform).toEqual({
        name: expected.parentPlatform.name,
        ...(expected.parentPlatform.logoUrl === null ? {} : { logoUrl: expected.parentPlatform.logoUrl }),
        ...(expected.parentPlatform.logoLightUrl === null
          ? {}
          : { logoLightUrl: expected.parentPlatform.logoLightUrl }),
      });
    }

    // A lookup carries the brand as the platform, never as a separate brand.
    expect(payment.brand).toBeUndefined();
    expect(payment.childPlatform).toBeUndefined();
    expect(result.matchedDestinations).toHaveLength(1);
    expect(result.matchedDestinations[0]!.value).toBe('bc1qgw3dzmhnyvcswc9r0v0z0ajtp8ulm4nuyeahwr');
  });
});
