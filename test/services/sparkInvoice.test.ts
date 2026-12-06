import { describe, expect, jest, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { AesEncryptionService } from '../../src/classes/aesEncryptionService.js';
import { DestinationType } from '../../src/enums/destinationType.js';
import { BrantaEnvironment } from '../../src/enums/brantaEnvironment.js';
import { toNormalizedHash } from '../../src/extensions/brantaExtensions.js';
import { IBrantaClient } from '../../src/interfaces/iBrantaClient.js';
import { Payment } from '../../src/models/payment.js';
import { VerifyStatus } from '../../src/models/verifyResult.js';
import { BrantaService } from '../../src/services/brantaService.js';

// Shared by every Branta SDK. The crypto vectors pin the derived key and the deterministic ciphertext.
const { crypto: vectors } = JSON.parse(
  readFileSync(join(process.cwd(), 'test/fixtures/spark-invoices.json'), 'utf8'),
) as { crypto: { name: string; invoice: string; secret: string; lookupValue: string }[] };

const aes = new AesEncryptionService();
const withAmount = vectors[0]!.invoice;
const noAmount = vectors[1]!.invoice;
const sparkAddress = 'spark1pgssyuuuhnrrdjswal5c3s3rafw9w3y5dd4cjy3duxlf7hjzkp0rqx6dj6mrhu';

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
  return { service, client, posted };
};

describe('spark_invoice', () => {
  test.each(vectors)('derivedKey_matchesEverySdk_$name', async (vector) => {
    const lowered = vector.invoice.toLowerCase();

    expect(await toNormalizedHash(vector.invoice)).toBe(vector.secret);
    expect(await aes.encrypt(lowered, vector.secret, true)).toBe(vector.lookupValue);
    expect(await aes.decrypt(vector.lookupValue, vector.secret)).toBe(lowered);
    // The same ciphertext whatever case the invoice was scanned in.
    expect(await toNormalizedHash(vector.invoice.toUpperCase())).toBe(vector.secret);
  });

  test('addPayment_sparkInvoice_postsTheDerivedKeyCiphertextAndNoPlaintext', async () => {
    const { service, posted } = fakeServer();
    const payment = service
      .createPaymentBuilder()
      .addDestination(withAmount, DestinationType.SparkInvoice)
      .setTtl(3600)
      .build();

    await service.addPayment(payment);

    expect(posted).toHaveLength(1);
    expect(posted[0]!.destinations[0]!.type).toBe(DestinationType.SparkInvoice);
    expect(posted[0]!.destinations[0]!.value).toBe(vectors[0]!.lookupValue);
    expect(JSON.stringify(posted)).not.toContain(withAmount);
    expect(JSON.stringify(posted)).not.toContain(withAmount.slice(0, 40));
    // The caller's Payment is unchanged, so a failed post can be retried.
    expect(payment.destinations[0]!.value).toBe(withAmount);
  });

  test('addPayment_sparkInvoiceWithoutType_isDetectedAndEncryptedTheSameWay', async () => {
    const { service, posted } = fakeServer();
    const payment = service.createPaymentBuilder().addDestination(noAmount).build();

    await service.addPayment(payment);

    expect(posted[0]!.destinations[0]!.type).toBe(DestinationType.SparkInvoice);
    expect(posted[0]!.destinations[0]!.value).toBe(vectors[1]!.lookupValue);
  });

  test('addPayment_sparkAddress_throwsBecauseItIsNotAnInvoice', async () => {
    const { service, client } = fakeServer();
    const payment = service.createPaymentBuilder().addDestination(sparkAddress, DestinationType.SparkInvoice).build();

    await expect(service.addPayment(payment)).rejects.toThrow("destination type 'spark_invoice' cannot be encrypted");
    expect(client.postPayment).not.toHaveBeenCalled();
  });

  test.each([
    ['as scanned', (invoice: string) => invoice],
    ['uppercase (QR alphanumeric mode)', (invoice: string) => invoice.toUpperCase()],
  ])('verify_postedSparkInvoice_isAMatch_%s', async (_label, shape) => {
    const { service } = fakeServer();
    await service.addPayment(service.createPaymentBuilder().addDestination(withAmount, DestinationType.SparkInvoice).build());

    const result = await service.verify(shape(withAmount));

    expect(result.status).toBe(VerifyStatus.Match);
    if (result.status !== VerifyStatus.Match) return;
    expect(result.matchedDestinations).toHaveLength(1);
    expect(result.matchedDestinations[0]!.type).toBe(DestinationType.SparkInvoice);
    expect(result.matchedDestinations[0]!.value).toBe(withAmount.toLowerCase());
  });

  test('verify_aDifferentInvoice_isUnknown', async () => {
    const { service } = fakeServer();
    await service.addPayment(service.createPaymentBuilder().addDestination(withAmount, DestinationType.SparkInvoice).build());

    // Same address and fields, so the invoice differs only in its last character.
    const altered = withAmount.slice(0, -1) + (withAmount.endsWith('v') ? 'w' : 'v');
    const result = await service.verify(altered);

    expect(result.status).toBe(VerifyStatus.Unknown);
  });

  test('verify_sparkAddress_isUnknownWithoutALookup', async () => {
    const { service, client } = fakeServer();

    const result = await service.verify(sparkAddress);

    expect(result.status).toBe(VerifyStatus.Unknown);
    expect(client.getPayments).not.toHaveBeenCalled();
  });

  test('verify_sparkUri_isUnknownWithoutALookup', async () => {
    const { service, client } = fakeServer();
    await service.addPayment(service.createPaymentBuilder().addDestination(withAmount, DestinationType.SparkInvoice).build());
    jest.mocked(client.getPayments).mockClear();

    const result = await service.verify(`spark:${withAmount}`);

    expect(result.status).toBe(VerifyStatus.Unknown);
    expect(client.getPayments).not.toHaveBeenCalled();
  });
});
