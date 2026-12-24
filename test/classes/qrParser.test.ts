import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, test } from '@jest/globals';

import {
  DestinationType,
  EVM_TOKEN_RAILS,
  SOLANA_TOKEN_RAILS,
  TON_TOKEN_RAILS,
  TRON_TOKEN_RAILS,
} from '../../src/enums/destinationType.js';
import { QRParser } from '../../src/classes/qrParser.js';

describe('QRParser', () => {
  test('qrParser_bitcoinUri_setsBitcoinAddressTypeAndDestination', () => {
    const result = new QRParser('bitcoin:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa');

    expect(result.destination).toBe('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa');
    expect(result.destinationType).toBe(DestinationType.BitcoinAddress);
    expect(result.onChainEncryptionText).toBeUndefined();
    expect(result.onChainEncryptionSecret).toBeUndefined();
  });

  test('qrParser_bitcoinUriWithBrantaParams_setsBrantaParams', () => {
    const result = new QRParser('bitcoin:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa?branta_id=abc%2Bdef%3D&branta_secret=1234');

    expect(result.destination).toBe('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa');
    expect(result.destinationType).toBe(DestinationType.BitcoinAddress);
    expect(result.onChainEncryptionText).toBe('abc+def=');
    expect(result.onChainEncryptionSecret).toBe('1234');
  });

  test('qrParser_bitcoinUri_decodesUriEncodedLightningParam', () => {
    const result = new QRParser('bitcoin:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa?lightning=lnbc100n1ptest%3Dpadded');

    expect(result.destinations).toHaveLength(2);
    expect(result.destinations[1]!.value).toBe('lnbc100n1ptest=padded');
    expect(result.destinations[1]!.type).toBe(DestinationType.Bolt11);
  });

  test('qrParser_bareBitcoinAddress_setsBitcoinAddressType', () => {
    const result = new QRParser('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa');

    expect(result.destination).toBe('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa');
    expect(result.destinationType).toBe(DestinationType.BitcoinAddress);
  });

  test.each(['tb1qtestaddress', 'TB1QTESTADDRESS', 'bcrt1qtestaddress', 'BCRT1QTESTADDRESS'])(
    'qrParser_bareTestnetBech32_%s_setsBitcoinAddressType',
    (address) => {
      const result = new QRParser(address);

      expect(result.destination).toBe(address);
      expect(result.destinationType).toBe(DestinationType.BitcoinAddress);
    },
  );

  test('qrParser_lightningBolt11Uri_setsBolt11Type', () => {
    const result = new QRParser('lightning:lnbc100n1ptest');

    expect(result.destination).toBe('lnbc100n1ptest');
    expect(result.destinationType).toBe(DestinationType.Bolt11);
  });

  test('qrParser_bareBolt11_setsBolt11Type', () => {
    const result = new QRParser('lnbc100n1ptest');

    expect(result.destination).toBe('lnbc100n1ptest');
    expect(result.destinationType).toBe(DestinationType.Bolt11);
  });

  test('qrParser_lightningOfferUri_isBindable', () => {
    const result = new QRParser('lightning:lno1qcptest');

    expect(result.destination).toBe('lno1qcptest');
    expect(result.hasUnverifiableInstruction).toBe(false);
  });

  test('qrParser_plainOffer_setsBolt12Type', () => {
    const result = new QRParser('lno1qcptest');

    expect(result.destination).toBe('lno1qcptest');
    expect(result.destinationType).toBe(DestinationType.Bolt12);
  });

  test('qrParser_lightningLnurlUri_isUnverifiable', () => {
    const result = new QRParser('lightning:LNURL1DP68GURN8GHJ');

    expect(result.destination).toBe('LNURL1DP68GURN8GHJ');
    expect(result.destinationType).toBeUndefined();
    expect(result.hasUnverifiableInstruction).toBe(true);
  });

  test('qrParser_plainLnurl_hasNoDestinationType', () => {
    const result = new QRParser('LNURL1DP68GURN8GHJ');

    expect(result.destination).toBe('LNURL1DP68GURN8GHJ');
    expect(result.destinationType).toBeUndefined();
  });

  test.each([
    '0x742d35Cc6634C0532925a3b844Bc454e4438f44e',
    'TJmUNSGV6b1CCVXN1KkABY49nUJGWDH3Hd',
  ])('qrParser_nonBitcoinAddress_%s_hasNoDestinationType', (value) => {
    const result = new QRParser(value);

    expect(result.destination).toBe(value);
    expect(result.destinationType).toBeUndefined();
  });

  test('qrParser_eip681_bindsDepositAddressAndOneToken', () => {
    const address = '0x1111111111111111111111111111111111111111';
    const result = new QRParser(
      `ethereum:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913@8453/transfer?address=${address}&uint256=1000000&branta_id=abc%2Bdef%3D&branta_secret=1234`,
    );

    expect(result.destination).toBe(address);
    expect(result.destinationType).toBe(DestinationType.UsdcBase);
    expect(result.destinations).toHaveLength(1);
    expect(result.destinations[0]!.secretKey).toBe(true);
    expect(result.expectedSecretKeyTypes).toEqual([DestinationType.UsdcBase]);
    expect(result.onChainEncryptionText).toBe('abc+def=');
    expect(result.onChainEncryptionSecret).toBe('1234');
  });

  test('qrParser_eip681_matchesContractCaseInsensitively', () => {
    const address = '0x278297528c32eCa01295B0d2135984d3442ec963';
    const result = new QRParser(
      `ethereum:0xC2132D05D31C914A87C6611C10748AEB04B58E8F@137/transfer?address=${address}&uint256=21`,
    );

    expect(result.destination).toBe(address);
    expect(result.destinationType).toBe(DestinationType.UsdtPolygon);
    expect(result.expectedSecretKeyTypes).toEqual([DestinationType.UsdtPolygon]);
    expect(result.onChainEncryptionText).toBeUndefined();
  });

  test.each(EVM_TOKEN_RAILS)('qrParser_eip681_$type_bindsDepositAndOneType', (rail) => {
    const address = '0x1111111111111111111111111111111111111111';
    const result = new QRParser(
      `ethereum:${rail.contract}@${rail.chainId}/transfer?address=${address}&uint256=1&branta_id=id&branta_secret=sec`,
    );

    expect(result.destination).toBe(address);
    expect(result.destinationType).toBe(rail.type);
    expect(result.expectedSecretKeyTypes).toEqual([rail.type]);
    expect(result.onChainEncryptionText).toBe('id');
    expect(result.onChainEncryptionSecret).toBe('sec');
  });

  test.each(SOLANA_TOKEN_RAILS)('qrParser_solanaPay_$type_bindsRecipientAndOneType', (rail) => {
    const recipient = 'DcMXDhhFJnoutz8oisA9XKUZRAarDVDqtpGjAcjxcQYL';
    const result = new QRParser(
      `solana:${recipient}?spl-token=${rail.mint}&amount=50.0&branta_id=abc%2Bdef%3D&branta_secret=sec`,
    );

    expect(result.destination).toBe(recipient);
    expect(result.destinationType).toBe(rail.type);
    expect(result.destinations).toHaveLength(1);
    expect(result.destinations[0]!.secretKey).toBe(true);
    expect(result.expectedSecretKeyTypes).toEqual([rail.type]);
    expect(result.onChainEncryptionText).toBe('abc+def=');
    expect(result.onChainEncryptionSecret).toBe('sec');
  });

  test('qrParser_solanaPay_keepsRecipientCase_andFirstRepeatedKeyWins', () => {
    const recipient = 'DcMXDhhFJnoutz8oisA9XKUZRAarDVDqtpGjAcjxcQYL';
    const [usdc, usdt] = [SOLANA_TOKEN_RAILS[0]!, SOLANA_TOKEN_RAILS[1]!];
    const result = new QRParser(
      `SOLANA:${recipient}?SPL-Token=${usdt.mint}&spl-token=${usdc.mint}&branta_id=id&branta_secret=sec`,
    );

    expect(result.destination).toBe(recipient);
    expect(result.destinationType).toBe(usdt.type);
  });

  test('qrParser_solanaPay_doesNotBindIncompleteForms', () => {
    const recipient = 'DcMXDhhFJnoutz8oisA9XKUZRAarDVDqtpGjAcjxcQYL';
    const mint = SOLANA_TOKEN_RAILS[1]!.mint;
    const forms = [
      `solana:${recipient}?amount=50.0&branta_id=abc&branta_secret=1234`,
      `solana:${recipient}?spl-token=${recipient}&branta_id=abc&branta_secret=1234`,
      `solana:${recipient}?spl-token=${mint.toLowerCase()}&branta_id=abc&branta_secret=1234`,
      `solana:https://example.com/pay?spl-token=${mint}&branta_id=abc&branta_secret=1234`,
      `solana:short?spl-token=${mint}&branta_id=abc&branta_secret=1234`,
      `solana:?spl-token=${mint}&branta_id=abc&branta_secret=1234`,
      `solana:/${recipient}?spl-token=${mint}&branta_id=abc&branta_secret=1234`,
      `solana://${recipient}?spl-token=${mint}&branta_id=abc&branta_secret=1234`,
      `sol:${recipient}?spl-token=${mint}&branta_id=abc&branta_secret=1234`,
    ];

    for (const uri of forms) {
      const result = new QRParser(uri);
      expect(result.expectedSecretKeyTypes).toBeUndefined();
      expect(result.onChainEncryptionText).toBeUndefined();
      expect(result.destinationType).toBeUndefined();
    }
  });

  test.each(TRON_TOKEN_RAILS)('qrParser_tron_$type_bindsRecipientAndOneType', (rail) => {
    const recipient = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
    const result = new QRParser(
      `tron:${recipient}?token=${rail.contract}&amount=50.0&branta_id=abc%2Bdef%3D&branta_secret=sec`,
    );

    expect(result.destination).toBe(recipient);
    expect(result.destinationType).toBe(rail.type);
    expect(result.destinations).toHaveLength(1);
    expect(result.destinations[0]!.secretKey).toBe(true);
    expect(result.expectedSecretKeyTypes).toEqual([rail.type]);
    expect(result.onChainEncryptionText).toBe('abc+def=');
    expect(result.onChainEncryptionSecret).toBe('sec');
  });

  test('qrParser_tron_keepsRecipientCase_andFirstRepeatedKeyWins', () => {
    const recipient = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
    const contract = TRON_TOKEN_RAILS[0]!.contract;
    const result = new QRParser(
      `TRON:${recipient}?TOKEN=${contract}&token=${recipient}&branta_id=id&branta_secret=sec#token=${recipient}`,
    );

    expect(result.destination).toBe(recipient);
    expect(result.destinationType).toBe(TRON_TOKEN_RAILS[0]!.type);
  });

  test('qrParser_tron_doesNotBindIncompleteForms', () => {
    const recipient = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
    const contract = TRON_TOKEN_RAILS[0]!.contract;
    const forms = [
      `tron:${recipient}?amount=50.0&branta_id=abc&branta_secret=1234`,
      `tron:${recipient}?token=${recipient}&branta_id=abc&branta_secret=1234`,
      `tron:${recipient}?token=${contract.toLowerCase()}&branta_id=abc&branta_secret=1234`,
      `tron:https://example.com/pay?token=${contract}&branta_id=abc&branta_secret=1234`,
      `tron:short?token=${contract}&branta_id=abc&branta_secret=1234`,
      `tron:?token=${contract}&branta_id=abc&branta_secret=1234`,
      `tron:${recipient.slice(1)}?token=${contract}&branta_id=abc&branta_secret=1234`,
      `tron:B${recipient.slice(1)}?token=${contract}&branta_id=abc&branta_secret=1234`,
      `tron:/${recipient}?token=${contract}&branta_id=abc&branta_secret=1234`,
      `tron://${recipient}?token=${contract}&branta_id=abc&branta_secret=1234`,
    ];

    for (const uri of forms) {
      const result = new QRParser(uri);
      expect(result.expectedSecretKeyTypes).toBeUndefined();
      expect(result.onChainEncryptionText).toBeUndefined();
      expect(result.destinationType).toBeUndefined();
      expect(result.destinations[0]!.secretKey).toBeUndefined();
    }
  });

  test('qrParser_eip681_doesNotBindIncompleteForms', () => {
    const deposit = '0x1111111111111111111111111111111111111111';
    const contract = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
    const forms = [
      `ethereum:${contract}/transfer?address=${deposit}&branta_id=abc&branta_secret=1234`,
      `ethereum:pay-${contract}@8453/transfer?address=${deposit}&branta_id=abc&branta_secret=1234`,
      `ethereum://${contract}@8453/transfer?address=${deposit}&branta_id=abc&branta_secret=1234`,
      `ethereum:${contract}@8453/approve?address=${deposit}&uint256=1&branta_id=abc&branta_secret=1234`,
      `ethereum:${contract}@8453/transfer?uint256=1&branta_id=abc&branta_secret=1234`,
    ];

    for (const uri of forms) {
      const result = new QRParser(uri);
      expect(result.expectedSecretKeyTypes).toBeUndefined();
      expect(result.onChainEncryptionText).toBeUndefined();
    }
  });

  test('qrParser_eip681_unknownContractOrOldScheme_doesNotBind', () => {
    const unknown = new QRParser(
      'ethereum:0x0000000000000000000000000000000000000001@1/transfer?address=0x1111111111111111111111111111111111111111&branta_id=abc&branta_secret=1234',
    );
    expect(unknown.destinationType).toBeUndefined();
    expect(unknown.expectedSecretKeyTypes).toBeUndefined();
    expect(unknown.onChainEncryptionText).toBeUndefined();

    const wrongChain = new QRParser(
      'ethereum:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913@1/transfer?address=0x1111111111111111111111111111111111111111&branta_id=abc&branta_secret=1234',
    );
    expect(wrongChain.expectedSecretKeyTypes).toBeUndefined();

    const legacy = new QRParser(
      'pol:0x278297528c32eCa01295B0d2135984d3442ec963?branta_id=abc&branta_secret=1234',
    );
    expect(legacy.expectedSecretKeyTypes).toBeUndefined();
    expect(legacy.onChainEncryptionText).toBeUndefined();
  });

  describe('Spark invoices', () => {
    type ParseVector = { name: string; input: string; type: string | null; value: string };
    // Shared by every Branta SDK. Each SDK keeps a copy and must agree on every vector.
    const { parse } = JSON.parse(
      readFileSync(join(process.cwd(), 'test/fixtures/spark-invoices.json'), 'utf8'),
    ) as { parse: ParseVector[] };

    test.each(parse)('qrParser_spark_$name', (vector) => {
      const result = new QRParser(vector.input);

      expect(result.destination).toBe(vector.value);
      expect(result.destinationType ?? null).toBe(vector.type);
      // A Spark invoice is looked up from the value. It carries no Branta params and no secret-key address.
      expect(result.expectedSecretKeyTypes).toBeUndefined();
      expect(result.hasBrantaParams()).toBe(false);
    });
  });

  describe('native ETH', () => {
    type Vector = { name: string; uri: string; bound: boolean; address?: string; id?: string | null; secret?: string | null };
    // Shared by every Branta SDK. Each SDK keeps a copy and must agree on every vector.
    const { vectors } = JSON.parse(
      readFileSync(join(process.cwd(), 'test/fixtures/native-eth-uris.json'), 'utf8'),
    ) as { vectors: Vector[] };

    test.each(vectors.filter((vector) => vector.bound))('qrParser_nativeEth_bound_$name', (vector) => {
      const result = new QRParser(vector.uri);

      expect(result.destinations).toEqual([
        { value: vector.address, type: DestinationType.EthEthereum, secretKey: true },
      ]);
      expect(result.expectedSecretKeyTypes).toEqual([DestinationType.EthEthereum]);
      expect(result.onChainEncryptionText).toBe(vector.id ?? undefined);
      expect(result.onChainEncryptionSecret).toBe(vector.secret ?? undefined);
    });

    test.each(vectors.filter((vector) => !vector.bound))('qrParser_nativeEth_notBound_$name', (vector) => {
      const result = new QRParser(vector.uri);

      expect(result.expectedSecretKeyTypes).toBeUndefined();
      expect(result.onChainEncryptionText).toBeUndefined();
      expect(result.onChainEncryptionSecret).toBeUndefined();
      expect(result.destinations.every((destination) => destination.secretKey !== true)).toBe(true);
    });

    test('qrParser_nativeEth_doesNotChangeTokenTransfers', () => {
      const token = EVM_TOKEN_RAILS[0]!;
      const recipient = '0x278297528c32eCa01295B0d2135984d3442ec963';
      const result = new QRParser(
        `ethereum:${token.contract}@${token.chainId}/transfer?address=${recipient}&uint256=1&branta_id=abc&branta_secret=sec`,
      );

      expect(result.destinations).toEqual([{ value: recipient, type: token.type, secretKey: true }]);
      expect(result.expectedSecretKeyTypes).toEqual([token.type]);
    });

    test('qrParser_nativeEth_aTokenUriNeverBindsTheNativeRail', () => {
      for (const token of EVM_TOKEN_RAILS) {
        const result = new QRParser(
          `ethereum:${token.contract}@${token.chainId}/transfer?address=0x278297528c32eCa01295B0d2135984d3442ec963&branta_id=abc&branta_secret=sec`,
        );

        expect(result.expectedSecretKeyTypes).not.toContain(DestinationType.EthEthereum);
      }
    });
  });

  test.each(TON_TOKEN_RAILS)('qrParser_ton_$type_bindsRecipientAndOneType', (rail) => {
    const recipient = 'UQDYzZmfsrGzhObKJUw4gzdeIxEai3jAFbiGKGwxvxHinf4K';
    const result = new QRParser(
      `ton://transfer/${recipient}?jetton=${rail.master}&amount=5000&text=hello&branta_id=abc%2Bdef%3D&branta_secret=sec`,
    );

    expect(result.destination).toBe(recipient);
    expect(result.destinationType).toBe(rail.type);
    expect(result.destinations).toHaveLength(1);
    expect(result.destinations[0]!.secretKey).toBe(true);
    expect(result.expectedSecretKeyTypes).toEqual([rail.type]);
    expect(result.onChainEncryptionText).toBe('abc+def=');
    expect(result.onChainEncryptionSecret).toBe('sec');
  });

  test('qrParser_ton_keepsRecipientCase_andFirstRepeatedKeyWins', () => {
    const recipient = 'UQDYzZmfsrGzhObKJUw4gzdeIxEai3jAFbiGKGwxvxHinf4K';
    const master = TON_TOKEN_RAILS[0]!.master;
    const result = new QRParser(
      `TON://transfer/${recipient}?JETTON=${master}&jetton=${recipient}&branta_id=id&branta_secret=sec#jetton=${recipient}`,
    );

    expect(result.destination).toBe(recipient);
    expect(result.destinationType).toBe(TON_TOKEN_RAILS[0]!.type);
  });

  test('qrParser_ton_ignoresTextBinAndExp', () => {
    const recipient = 'UQDYzZmfsrGzhObKJUw4gzdeIxEai3jAFbiGKGwxvxHinf4K';
    const master = TON_TOKEN_RAILS[0]!.master;
    const result = new QRParser(
      `ton://transfer/${recipient}?jetton=${master}&amount=1&text=x&bin=te6cc&exp=1900000000&branta_id=id&branta_secret=sec`,
    );

    expect(result.destination).toBe(recipient);
    expect(result.destinationType).toBe(TON_TOKEN_RAILS[0]!.type);
  });

  test('qrParser_ton_doesNotBindIncompleteForms', () => {
    const recipient = 'UQDYzZmfsrGzhObKJUw4gzdeIxEai3jAFbiGKGwxvxHinf4K';
    const master = TON_TOKEN_RAILS[0]!.master;
    const brantaParams = 'branta_id=abc&branta_secret=1234';
    const forms = [
      `ton://transfer/${recipient}?amount=5000&${brantaParams}`,
      `ton://transfer/${recipient}?jetton=${recipient}&${brantaParams}`,
      `ton://transfer/${recipient}?jetton=${master.toLowerCase()}&${brantaParams}`,
      `ton://transfer/${recipient.slice(1)}?jetton=${master}&${brantaParams}`,
      `ton://transfer/${recipient}A?jetton=${master}&${brantaParams}`,
      `ton://transfer/0:83dfd552e63729b472fcbcc8c45ebcc6691702558b68ec7527e1ba403a0f31a8?jetton=${master}&${brantaParams}`,
      `ton://transfer/?jetton=${master}&${brantaParams}`,
      `ton://transfer/${recipient}/?jetton=${master}&${brantaParams}`,
      `ton://transfer//${recipient}?jetton=${master}&${brantaParams}`,
      `ton://send/${recipient}?jetton=${master}&${brantaParams}`,
      `ton:${recipient}?jetton=${master}&${brantaParams}`,
      `ton:transfer/${recipient}?jetton=${master}&${brantaParams}`,
      `ton://${recipient}?jetton=${master}&${brantaParams}`,
    ];

    for (const uri of forms) {
      const result = new QRParser(uri);
      expect(result.expectedSecretKeyTypes).toBeUndefined();
      expect(result.onChainEncryptionText).toBeUndefined();
      expect(result.destinationType).toBeUndefined();
      expect(result.destinations[0]!.secretKey).toBeUndefined();
    }
  });

  // The path is checked on the raw text, so a URL parser and a wallet cannot read different recipients.
  test('qrParser_ton_doesNotBindUserinfoPortHostCaseOrDotSegments', () => {
    const recipient = 'UQDYzZmfsrGzhObKJUw4gzdeIxEai3jAFbiGKGwxvxHinf4K';
    const other = 'EQDtFpEwcFAEcRe5mLVh2N6C0y-_tur3BYOM93pEZPw390by';
    const master = TON_TOKEN_RAILS[0]!.master;
    const brantaParams = 'branta_id=abc&branta_secret=1234';
    const forms = [
      `ton://x@transfer/${recipient}?jetton=${master}&${brantaParams}`,
      `ton://${other}@transfer/${recipient}?jetton=${master}&${brantaParams}`,
      `ton://transfer@transfer/${recipient}?jetton=${master}&${brantaParams}`,
      `ton://transfer:80/${recipient}?jetton=${master}&${brantaParams}`,
      `ton://transfer:/${recipient}?jetton=${master}&${brantaParams}`,
      `ton://TRANSFER/${recipient}?jetton=${master}&${brantaParams}`,
      `ton://transfer/${other}/../${recipient}?jetton=${master}&${brantaParams}`,
      `ton://transfer/./${recipient}?jetton=${master}&${brantaParams}`,
      `ton://transfer/%45${recipient.slice(1)}?jetton=${master}&${brantaParams}`,
    ];

    for (const uri of forms) {
      const result = new QRParser(uri);
      expect(result.expectedSecretKeyTypes).toBeUndefined();
      expect(result.onChainEncryptionText).toBeUndefined();
      expect(result.destinationType).toBeUndefined();
      expect(result.destinations[0]!.secretKey).toBeUndefined();
    }
  });

  test.each([
    ['tron', 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb'],
    ['ton', 'EQDtFpEwcFAEcRe5mLVh2N6C0y-_tur3BYOM93pEZPw390by'],
    ['sol', '7EqQdEULxWcraVx3mXKFjc84LhCkMGZCkRuDofycyinf'],
  ] as const)('qrParser_%sUri_doesNotBind', (scheme, address) => {
    const result = new QRParser(
      `${scheme}:${address}?branta_id=enc%2Bid&branta_secret=secret`,
    );

    expect(result.destinationType).toBeUndefined();
    expect(result.expectedSecretKeyTypes).toBeUndefined();
    expect(result.onChainEncryptionText).toBeUndefined();
    expect(result.onChainEncryptionSecret).toBeUndefined();
    expect(result.destinations[0]!.secretKey).toBeUndefined();
  });

  test('qrParser_arkAddress_setsArkAddressType', () => {
    const result = new QRParser('ark1qqjqtest');

    expect(result.destination).toBe('ark1qqjqtest');
    expect(result.destinationType).toBe(DestinationType.ArkAddress);
  });

  test('qrParser_signetArkAddress_setsArkAddressType', () => {
    const result = new QRParser('tark1qqjqtest');

    expect(result.destination).toBe('tark1qqjqtest');
    expect(result.destinationType).toBe(DestinationType.ArkAddress);
  });

  test('qrParser_silentPaymentAddress_setsSilentPaymentType', () => {
    const result = new QRParser('sp1qqwl5p9jhz0000h5zkvlf9gfqv9dl9qjp5ggq5x3fw');

    expect(result.destination).toBe('sp1qqwl5p9jhz0000h5zkvlf9gfqv9dl9qjp5ggq5x3fw');
    expect(result.destinationType).toBe(DestinationType.SilentPayment);
  });

  test('qrParser_testnetSilentPaymentAddress_setsSilentPaymentType', () => {
    const result = new QRParser('tsp1qqwl5p9jhz0000h5zkvlf9gfqv9dl9qjp5ggq5x3fw');

    expect(result.destination).toBe('tsp1qqwl5p9jhz0000h5zkvlf9gfqv9dl9qjp5ggq5x3fw');
    expect(result.destinationType).toBe(DestinationType.SilentPayment);
  });

  test('qrParser_unrecognizedText_setsUndefinedType', () => {
    const result = new QRParser('not-any-known-format');

    expect(result.destination).toBe('not-any-known-format');
    expect(result.destinationType).toBeUndefined();
  });

  test('qrParser_leadingTrailingWhitespace_isTrimmed', () => {
    const result = new QRParser('  lnbc100n1ptest  ');

    expect(result.destination).toBe('lnbc100n1ptest');
    expect(result.destinationType).toBe(DestinationType.Bolt11);
  });

  test('qrParser_combinedQR_shouldParse', () => {
    const result = new QRParser('bitcoin:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa?&lightning=lnbc100n1ptest');

    expect(result.destinations).toHaveLength(2);
    expect(result.destination).toBe('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa');
    expect(result.destinationType).toBe(DestinationType.BitcoinAddress);
    expect(result.destinations[1]!.value).toBe('lnbc100n1ptest');
    expect(result.destinations[1]!.type).toBe(DestinationType.Bolt11);
    expect(result.hasBrantaParams()).toBe(false);
  });

  test('qrParser_combinedQRWithMultipleAlts_shouldParse', () => {
    const result = new QRParser('bitcoin:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa?&lightning=lnbc100n1ptest&ark=ark100testaddress');

    expect(result.destinations).toHaveLength(3);
    expect(result.destination).toBe('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa');
    expect(result.destinationType).toBe(DestinationType.BitcoinAddress);
    expect(result.destinations[1]!.value).toBe('lnbc100n1ptest');
    expect(result.destinations[1]!.type).toBe(DestinationType.Bolt11);
    expect(result.destinations[2]!.value).toBe('ark100testaddress');
    expect(result.destinations[2]!.type).toBe(DestinationType.ArkAddress);
    expect(result.hasBrantaParams()).toBe(false);
  });

  test('qrParser_bitcoinUriWithSilentPaymentParam_addsSilentPaymentDestination', () => {
    const result = new QRParser('bitcoin:1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa?silent_payment=sp1qqwl5p9jhz0000h5zkvlf9gfqv9dl9qjp5ggq5x3fw');

    expect(result.destinations).toHaveLength(2);
    expect(result.destination).toBe('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa');
    expect(result.destinationType).toBe(DestinationType.BitcoinAddress);
    expect(result.destinations[1]!.value).toBe('sp1qqwl5p9jhz0000h5zkvlf9gfqv9dl9qjp5ggq5x3fw');
    expect(result.destinations[1]!.type).toBe(DestinationType.SilentPayment);
  });

  // URL parsers drop tab/LF/CR anywhere and leading C0 controls before reading the
  // scheme. Destination typing has to see that same text, or a hidden character
  // inside "bitcoin" leaves the address untyped and the swap check never runs.
  test.each([
    ['tab', 'bitcoi\tn:'],
    ['line feed', 'bitcoi\nn:'],
    ['carriage return', 'bitcoi\rn:'],
    ['leading control', '\x01bitcoin:'],
  ])('qrParser_controlCharInScheme_%s_typesBitcoinAddress', (_label, prefix) => {
    const result = new QRParser(`${prefix}1attackeraddr?branta_id=ID1&branta_secret=SEC1`);

    expect(result.hasBrantaParams()).toBe(true);
    expect(result.destination).toBe('1attackeraddr');
    expect(result.destinationType).toBe(DestinationType.BitcoinAddress);
    expect(result.onChainEncryptionText).toBe('ID1');
    expect(result.onChainEncryptionSecret).toBe('SEC1');
  });

  test('qrParser_tabInsideAddress_usesTheAddressAUrlParserWouldPay', () => {
    const result = new QRParser('bitcoin:1attac\tkeraddr?branta_id=ID1&branta_secret=SEC1');

    expect(result.destination).toBe('1attackeraddr');
    expect(result.destinationType).toBe(DestinationType.BitcoinAddress);
  });

  test('qrParser_bip321BcAndTb_areOnChainAddresses', () => {
    const result = new QRParser('bitcoin:?bc=bc1qmerchant&tb=tb1qtest');

    expect(result.destination).toBe('');
    expect(result.destinations.map((d) => d.value)).toEqual(['', 'bc1qmerchant', 'tb1qtest']);
    expect(result.destinations[1]!.type).toBe(DestinationType.BitcoinAddress);
    expect(result.destinations[2]!.type).toBe(DestinationType.BitcoinAddress);
    expect(result.hasUnverifiableInstruction).toBe(false);
  });

  test('qrParser_spParam_addsSilentPayment', () => {
    const result = new QRParser('bitcoin:bc1qmerchant?sp=sp1qqexample');

    expect(result.destinations[1]).toMatchObject({
      value: 'sp1qqexample',
      type: DestinationType.SilentPayment,
    });
    expect(result.hasUnverifiableInstruction).toBe(false);
  });

  test.each(['lno', 'bolt12'])('qrParser_%sParam_addsOffer', (key) => {
    const result = new QRParser(`bitcoin:bc1qrecipient?${key}=lno1qqexample`);

    expect(result.destinations.map((d) => d.value)).toEqual(['bc1qrecipient', 'lno1qqexample']);
    expect(result.destinations[1]!.type).toBe(DestinationType.Bolt12);
    expect(result.hasUnverifiableInstruction).toBe(false);
  });

  test.each(['lno', 'bolt12'])('qrParser_%sParamThatIsNotAnOffer_isUnverifiable', (key) => {
    const result = new QRParser(`bitcoin:bc1qrecipient?${key}=lnurl1dp68gurn8ghj`);

    expect(result.destinations.map((d) => d.value)).toEqual(['bc1qrecipient']);
    expect(result.hasUnverifiableInstruction).toBe(true);
  });

  test('qrParser_payQuery_isUnverifiable', () => {
    const pay = new QRParser('bitcoin:bc1qrecipient?pay=bitcoin:bc1qother');

    expect(pay.hasUnverifiableInstruction).toBe(true);
    expect(pay.destinations.map((d) => d.value)).toEqual(['bc1qrecipient']);
  });

  test('qrParser_tabInsideLightningScheme_stillTypesBolt11', () => {
    const result = new QRParser('lightnin\tg:lnbc100n1ptest');

    expect(result.destination).toBe('lnbc100n1ptest');
    expect(result.destinationType).toBe(DestinationType.Bolt11);
  });
});
