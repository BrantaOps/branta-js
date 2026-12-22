import { describe, expect, test } from '@jest/globals';

import { BrantaEnvironment } from '../../src/enums/brantaEnvironment.js';
import {
  apiKeyMatchesEnvironment,
  getApiKeyEnvironment,
  getDerivedKeyType,
  getUrl,
  isArk,
  isBolt11,
  isSilentPayment,
  isSparkInvoice,
  toNormalizedHash,
  toUrlFragment,
} from '../../src/extensions/brantaExtensions.js';
import { DestinationType } from '../../src/enums/destinationType.js';

describe('API key environment', () => {
  const hex = 'a'.repeat(64);

  test('getApiKeyEnvironment_readsThePrefix', () => {
    expect(getApiKeyEnvironment(`branta_live_${hex}`)).toBe(BrantaEnvironment.Production);
    expect(getApiKeyEnvironment(`branta_staging_${hex}`)).toBe(BrantaEnvironment.Staging);
    expect(getApiKeyEnvironment(`branta_dev_${hex}`)).toBe(BrantaEnvironment.Localhost);
  });

  test('getApiKeyEnvironment_keyWithoutAKnownPrefix_isUndefined', () => {
    expect(getApiKeyEnvironment(hex)).toBeUndefined();
    expect(getApiKeyEnvironment(`branta_other_${hex}`)).toBeUndefined();
    expect(getApiKeyEnvironment('')).toBeUndefined();
  });

  test('apiKeyMatchesEnvironment_onlyRejectsAKnownPrefixForAnotherEnvironment', () => {
    expect(apiKeyMatchesEnvironment(`branta_live_${hex}`, BrantaEnvironment.Production)).toBe(true);
    expect(apiKeyMatchesEnvironment(`branta_live_${hex}`, BrantaEnvironment.Staging)).toBe(false);
    expect(apiKeyMatchesEnvironment(`branta_staging_${hex}`, BrantaEnvironment.Production)).toBe(false);
    expect(apiKeyMatchesEnvironment(`branta_dev_${hex}`, BrantaEnvironment.Production)).toBe(false);
    // Keys issued before prefixes existed carry none, so they pass in every environment.
    expect(apiKeyMatchesEnvironment(hex, BrantaEnvironment.Production)).toBe(true);
    expect(apiKeyMatchesEnvironment(hex, BrantaEnvironment.Staging)).toBe(true);
    expect(apiKeyMatchesEnvironment('test-key', BrantaEnvironment.Localhost)).toBe(true);
  });
});

describe('BrantaExtensions', () => {
  test('getUrl_localhost', () => {
    expect(getUrl(BrantaEnvironment.Localhost)).toBe('http://localhost:3000');
  });

  test('getUrl_production', () => {
    expect(getUrl(BrantaEnvironment.Production)).toBe('https://api.branta.pro');
  });

  test('getUrl_staging', () => {
    expect(getUrl(BrantaEnvironment.Staging)).toBe('https://api.staging.branta.pro');
  });

  // isBolt11

  test('isBolt11_returnsTrue_forLnbcPrefix', () => {
    expect(isBolt11('lnbc100n1ptest')).toBe(true);
  });

  test('isBolt11_returnsTrue_forLntbPrefix', () => {
    expect(isBolt11('lntb100n1ptest')).toBe(true);
  });

  test('isBolt11_returnsTrue_forLnbcrtPrefix', () => {
    expect(isBolt11('lnbcrt100n1ptest')).toBe(true);
  });

  test('isBolt11_isCaseInsensitive', () => {
    expect(isBolt11('LNBC100N1PTEST')).toBe(true);
  });

  test('isBolt11_returnsFalse_forNonBolt11Values', () => {
    expect(isBolt11('bc1qabc')).toBe(false);
    expect(isBolt11('ark1qqjqtest')).toBe(false);
  });

  // isArk

  test('isArk_returnsTrue_forArk1Prefix', () => {
    expect(isArk('ark1qqjqtest')).toBe(true);
  });

  test('isArk_isCaseInsensitive', () => {
    expect(isArk('ARK1QQJQTEST')).toBe(true);
  });

  test('isArk_returnsTrue_forTark1Prefix', () => {
    expect(isArk('tark1qqjqtest')).toBe(true);
    expect(isArk('TARK1QQJQTEST')).toBe(true);
  });

  test('isArk_returnsFalse_forNonArkValues', () => {
    expect(isArk('bc1qabc')).toBe(false);
  });

  // isSilentPayment

  test('isSilentPayment_returnsTrue_forSp1Prefix', () => {
    expect(isSilentPayment('sp1qqwl5p9jhz0000h5zkvlf9gfqv9dl9qjp5ggq5x3fw')).toBe(true);
  });

  test('isSilentPayment_returnsTrue_forTsp1Prefix', () => {
    expect(isSilentPayment('tsp1qqwl5p9jhz0000h5zkvlf9gfqv9dl9qjp5ggq5x3fw')).toBe(true);
  });

  test('isSilentPayment_isCaseInsensitive', () => {
    expect(isSilentPayment('SP1QQWL5P9JHZ')).toBe(true);
  });

  test('isSilentPayment_returnsFalse_forNonSpValues', () => {
    expect(isSilentPayment('bc1qabc')).toBe(false);
    expect(isSilentPayment('ark1qqjqtest')).toBe(false);
  });

  // getDerivedKeyType

  test('getDerivedKeyType_returnsBolt11_forBolt11Invoice', () => {
    expect(getDerivedKeyType('lnbc100n1ptest')).toBe(DestinationType.Bolt11);
  });

  test('getDerivedKeyType_returnsArkAddress_forArkAddress', () => {
    expect(getDerivedKeyType('ark1qqjqtest')).toBe(DestinationType.ArkAddress);
    expect(getDerivedKeyType('tark1qqjqtest')).toBe(DestinationType.ArkAddress);
  });

  test('getDerivedKeyType_returnsSilentPayment_forSilentPaymentAddress', () => {
    expect(getDerivedKeyType('sp1qqwl5p9jhz0000h5zkvlf9gfqv9dl9qjp5ggq5x3fw')).toBe(DestinationType.SilentPayment);
  });

  test('getDerivedKeyType_returnsSparkInvoice_forSparkInvoice', () => {
    const invoice = `spark1p${'q'.repeat(150)}`;
    expect(getDerivedKeyType(invoice)).toBe(DestinationType.SparkInvoice);
    expect(getDerivedKeyType(invoice.toUpperCase())).toBe(DestinationType.SparkInvoice);
  });

  test('getDerivedKeyType_returnsUndefined_forSparkAddress', () => {
    expect(getDerivedKeyType('spark1pgssyuuuhnrrdjswal5c3s3rafw9w3y5dd4cjy3duxlf7hjzkp0rqx6dj6mrhu')).toBeUndefined();
  });

  // isSparkInvoice

  test('isSparkInvoice_acceptsAllFiveNetworkPrefixes', () => {
    for (const prefix of ['spark1', 'sparkrt1', 'sparkt1', 'sparks1', 'sparkl1']) {
      expect(isSparkInvoice(prefix + 'q'.repeat(120))).toBe(true);
    }
  });

  test('isSparkInvoice_needsMoreThan100Characters', () => {
    expect(isSparkInvoice('spark1' + 'q'.repeat(94))).toBe(false);
    expect(isSparkInvoice('spark1' + 'q'.repeat(95))).toBe(true);
  });

  test('isSparkInvoice_rejectsCharactersOutsideBech32AndUnlistedPrefixes', () => {
    expect(isSparkInvoice('spark1' + 'q'.repeat(120) + 'b')).toBe(false);
    expect(isSparkInvoice('sparkx1' + 'q'.repeat(120))).toBe(false);
    expect(isSparkInvoice('spark' + 'q'.repeat(120))).toBe(false);
    expect(isSparkInvoice('')).toBe(false);
  });

  test('getDerivedKeyType_returnsUndefined_forBitcoinAddress', () => {
    expect(getDerivedKeyType('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa')).toBeUndefined();
  });

  // toNormalizedHash

  test('toNormalizedHash_returns64CharUppercaseHex', async () => {
    const hash = await toNormalizedHash('lnbc100n1ptest');
    expect(hash).toMatch(/^[0-9A-F]{64}$/);
  });

  test('toNormalizedHash_isCaseInsensitive', async () => {
    const hash = await toNormalizedHash('lnbc100n1ptest');
    const hashUpper = await toNormalizedHash('LNBC100N1PTEST');
    expect(hash).toBe(hashUpper);
  });

  // Fixed vectors, asserted by every Branta SDK.
  test('toNormalizedHash_fixedVector_matchesEverySdk', async () => {
    expect(await toNormalizedHash('test')).toBe('9F86D081884C7D659A2FEAA0C55AD015A3BF4F1B2B0B822CD15D6C15B0F00A08');
    expect(await toNormalizedHash('TEST')).toBe('9F86D081884C7D659A2FEAA0C55AD015A3BF4F1B2B0B822CD15D6C15B0F00A08');
    expect(await toNormalizedHash('LNBC10U1PTestInvoice')).toBe(
      '261D7974DC0541402A222AC17973D3FF412878C1C179FCD4D866094D610B4496',
    );
  });

  // toUrlFragment

  test('toUrlFragment_formatsPairsWithKPrefix', () => {
    expect(toUrlFragment({ id1: 'secret1' })).toBe('#k-id1=secret1');
  });

  test('toUrlFragment_joinsMultiplePairsWithAmpersand', () => {
    expect(toUrlFragment({ a: '1', b: '2' })).toBe('#k-a=1&k-b=2');
  });

  test('toUrlFragment_encodesReservedCharacters', () => {
    expect(toUrlFragment({ 'AAAA&k-BBBB': 'sec ret&=#' })).toBe('#k-AAAA%26k-BBBB=sec%20ret%26%3D%23');
  });
});
