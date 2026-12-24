import { describe, expect, jest, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { AesEncryptionService } from '../../src/classes/aesEncryptionService.js';
import { QRParser } from '../../src/classes/qrParser.js';
import { DestinationType } from '../../src/enums/destinationType.js';
import { BrantaEnvironment } from '../../src/enums/brantaEnvironment.js';
import {
  getDerivedKeyType,
  normalizeDerivedKeyValue,
  toNormalizedHash,
} from '../../src/extensions/brantaExtensions.js';
import { IBrantaClient } from '../../src/interfaces/iBrantaClient.js';
import { Payment } from '../../src/models/payment.js';
import { VerifyStatus } from '../../src/models/verifyResult.js';
import { BrantaService } from '../../src/services/brantaService.js';

// Shared by every Branta SDK.
const fixture = JSON.parse(readFileSync(join(process.cwd(), 'test/fixtures/bolt12-offers.json'), 'utf8')) as {
  offer: string;
  parse: { name: string; input: string; value: string | null }[];
  uris: { name: string; input: string }[];
  crypto: { secret: string; lookupValue: string };
};

const { offer, crypto: vector } = fixture;
const otherOffer = `${offer}qq`;
const invoice = 'lnbc100n1pbolt12test';
const address = 'bc1qbolt12test';
const aes = new AesEncryptionService();

// A fake server that keeps what addPayment posts and answers GETs from it, with real encryption on both sides.
const fakeServer = () => {
  const stored = new Map<string, Payment>();
  const posted: Payment[] = [];
  const client: IBrantaClient = {
    getPayments: jest.fn(async (lookup: string) => {
      const payment = stored.get(lookup);
      return payment === undefined ? [] : [structuredClone(payment)];
    }),
    postPayment: jest.fn(async (payment: Payment) => {
      posted.push(structuredClone(payment));
      for (const destination of payment.destinations) stored.set(destination.value, structuredClone(payment));
      return payment;
    }),
    isApiKeyValid: jest.fn(async () => true),
  };
  const service = new BrantaService({ environment: BrantaEnvironment.Staging }, { client });
  const post = async (...values: string[]) => {
    const builder = service.createPaymentBuilder();
    for (const value of values) builder.addDestination(value);
    return service.addPayment(builder.build());
  };
  return { service, client, posted, post };
};

describe('bolt12', () => {
  test('derivedKey_matchesEverySdk', async () => {
    expect(await toNormalizedHash(offer)).toBe(vector.secret);
    expect(await aes.encrypt(offer, vector.secret, true)).toBe(vector.lookupValue);
    expect(await aes.decrypt(vector.lookupValue, vector.secret)).toBe(offer);
  });

  test.each(fixture.parse)('parse_$name', ({ input, value }) => {
    const parsed = new QRParser(input).destination!;

    if (value === null) {
      expect(getDerivedKeyType(parsed)).toBeUndefined();
      return;
    }
    expect(getDerivedKeyType(parsed)).toBe(DestinationType.Bolt12);
    expect(normalizeDerivedKeyValue(parsed)).toBe(value);
  });

  test.each(fixture.parse.filter((v) => v.value === null))('verify_notAnOffer_doesNotLookUp_$name', async ({ input }) => {
    const { service, client } = fakeServer();

    expect((await service.verify(input)).status).toBe(VerifyStatus.Unknown);
    expect(client.getPayments).not.toHaveBeenCalled();
  });

  test.each(fixture.parse.filter((v) => v.value !== null))('addPayment_postsOneCiphertext_$name', async ({ input }) => {
    const { posted, post } = fakeServer();

    await post(input);

    expect(posted[0]!.destinations[0]!.type).toBe(DestinationType.Bolt12);
    expect(posted[0]!.destinations[0]!.value).toBe(vector.lookupValue);
    expect(JSON.stringify(posted)).not.toContain(offer.slice(0, 40));
  });

  test.each([...fixture.uris, ...fixture.parse.filter((v) => v.value !== null)])(
    'verify_matches_$name',
    async ({ input }) => {
      const { service, post } = fakeServer();
      await post(offer);

      const result = await service.verify(input);

      expect(result.status).toBe(VerifyStatus.Match);
      if (result.status !== VerifyStatus.Match) return;
      expect(result.matchedDestinations.map((d) => [d.type, d.value])).toEqual([[DestinationType.Bolt12, offer]]);
    },
  );

  test('verify_offerNotPosted_isUnknownWithAnEncryptedVerifyUrl', async () => {
    const { service } = fakeServer();

    const result = await service.verify(`bitcoin:?lno=${offer}`);

    expect(result.status).toBe(VerifyStatus.Unknown);
    expect(result.verifyUrl).toContain(encodeURIComponent(vector.lookupValue));
    expect(result.verifyUrl).not.toContain(offer);
  });

  test('verify_offerAndInvoiceWithNoAddress_needsBoth', async () => {
    const { service, post } = fakeServer();
    await post(offer, invoice);

    const both = await service.verify(`bitcoin:?lno=${offer}&lightning=${invoice}`);
    const swappedInvoice = await service.verify(`bitcoin:?lno=${offer}&lightning=lnbc100n1pattacker`);
    const swappedOffer = await service.verify(`bitcoin:?lno=${otherOffer}&lightning=${invoice}`);

    expect(both.status).toBe(VerifyStatus.Match);
    expect(swappedInvoice.status).toBe(VerifyStatus.Unknown);
    expect(swappedOffer.status).toBe(VerifyStatus.Unknown);
  });

  test('verify_addressAndOfferWithBrantaParams_needsBoth', async () => {
    const { service, post, posted } = fakeServer();
    const { secret } = await post(address, offer);
    const branta = `branta_id=${encodeURIComponent(posted[0]!.destinations[0]!.value)}&branta_secret=${secret}`;

    const both = await service.verify(`bitcoin:${address}?lno=${offer}&${branta}`);
    const swapped = await service.verify(`bitcoin:${address}?lno=${otherOffer}&${branta}`);

    expect(both.status).toBe(VerifyStatus.Match);
    if (both.status === VerifyStatus.Match) {
      expect(both.matchedDestinations.map((d) => d.type)).toEqual([
        DestinationType.BitcoinAddress,
        DestinationType.Bolt12,
      ]);
    }
    expect(swapped.status).toBe(VerifyStatus.Unknown);
  });

  test.each([
    ['an address', `bitcoin:${address}?lno=${offer}`],
    ['a bc parameter', `bitcoin:?bc=${address}&lno=${offer}`],
  ])('verify_%s_withoutBrantaParams_doesNotMatchOnTheOfferAlone', async (_name, uri) => {
    const { service, client, post } = fakeServer();
    await post(offer);

    expect((await service.verify(uri)).status).toBe(VerifyStatus.Unknown);
    expect(client.getPayments).not.toHaveBeenCalled();
  });

  test('addPayment_bolt12ThatIsNotAnOffer_throws', async () => {
    const { service } = fakeServer();
    const payment = service.createPaymentBuilder().addDestination(`${offer}+`, DestinationType.Bolt12).build();

    await expect(service.addPayment(payment)).rejects.toThrow('cannot be encrypted');
  });
});
