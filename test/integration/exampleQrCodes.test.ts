import { describe, expect, test } from '@jest/globals';

import { BrantaEnvironment } from '../../src/enums/brantaEnvironment.js';
import { DestinationType } from '../../src/enums/destinationType.js';
import { VerifyResult, VerifyStatus } from '../../src/models/verifyResult.js';
import { BrantaService } from '../../src/services/brantaService.js';

const apiKey = process.env.BRANTA_API_KEY;
const integrationMetricsToken = process.env.BRANTA_INTEGRATION_METRICS_TOKEN;

const fetchLive: typeof fetch = (input, init) => {
  if (integrationMetricsToken === undefined || integrationMetricsToken === '') {
    return fetch(input, init);
  }
  const headers = new Headers(init?.headers);
  headers.set('X-Branta-Integration-Token', integrationMetricsToken);
  return fetch(input, { ...init, headers });
};

const makeService = (environment: BrantaEnvironment) =>
  new BrantaService({ environment, apiKey: apiKey, fetchImpl: fetchLive });

// Live lookups of the published example QR codes. Skipped unless
// BRANTA_RUN_INTEGRATION=1 — local `npm test` and PR CI must not hit Guardrail.
const describeLive = process.env.BRANTA_RUN_INTEGRATION === '1' ? describe : describe.skip;

describeLive('Production', () => {
  const service = makeService(BrantaEnvironment.Production);

  const onChain = 'bitcoin:bc1qu3k6geqdjncaarsu2vq56tt8php5vsug9kasmq';
  const lightning =
    'lightning:lnbc17760n1p4r4tqupp5yuapqmxldkc8smuwa6t8shkdg9gezulu0vc7htepfsvweph8kqfsdphgfexzmn5vysygetkv4kx7ur9wgsyc6t8dp6xu6twvusy27rpd4cxcegcqzzsxq97zvuqsp53564rg6w4xjqy7jamcfqxyy83a0j8nzfs0wpevs37t5ln49q6hrs9qxpqysgq47hpqmv34g25le8sceq9jdvul2nz7ucyu0vucv56nlfe40x7n3jsu8duxjrn6tgvdspt872crk9zeatafznm9c57m039z7wyx6g3njsqkchkdh';
  const brantaOnChain =
    'bitcoin:bc1q6745z6cy3u0k9nprurh3x804c4r7u3u8vxca2n?branta_id=Qy4e3KJ9yRs%2BVWq59aSTC6o%2F6vbCnw0v7ZutEs1mxjpGM2i5DgVVl7G0TwFO9CqQ1ws3zNqogQu%2B2%2Bx3U%2BQ8%2FSZtwgjezw%3D%3D&branta_secret=f9b0fd20-b402-4cd2-b68f-3ae3db52dbf5';
  const brantaLightning =
    'lightning:lnbc17760n1p4r4flypp5k56kq3v2935rl3glkqu9vngfueud2zj87hjcff3t0kn0yrge0pfqdzjgfexzmn5vysz6gzyv4mx2mr0wpjhygzvd9nksarwd9hxwgz6v4ex7gztdehhwmr9v3nk2gz90psk6urvv5cqzzsxq97zvuqsp5hut3t0l0s5mvp9yr06v4253kqtf452z6c65s6g9sga445hc03v6s9qxpqysgqqm430zkk9uymjgvllr3aha88hc6q59etxasfqswn8r8pfm3dstlpp46azv906xtcj3wzprxup5fxn65a5wymt7zzq9sw9qdzx8rgdhcpk80nrg';
  const brantaUnified =
    'bitcoin:bc1qu3k6geqdjncaarsu2vq56tt8php5vsug9kasmq?lightning=lnbc17760n1p4r4tqupp5yuapqmxldkc8smuwa6t8shkdg9gezulu0vc7htepfsvweph8kqfsdphgfexzmn5vysygetkv4kx7ur9wgsyc6t8dp6xu6twvusy27rpd4cxcegcqzzsxq97zvuqsp53564rg6w4xjqy7jamcfqxyy83a0j8nzfs0wpevs37t5ln49q6hrs9qxpqysgq47hpqmv34g25le8sceq9jdvul2nz7ucyu0vucv56nlfe40x7n3jsu8duxjrn6tgvdspt872crk9zeatafznm9c57m039z7wyx6g3njsqkchkdh&branta_id=%2BbcErHkjD6aDfvhegd1CPRgQQwes64aMIqPXCRBVKP88d982zJt7TUHTq%2B11O9ij9HFzXC%2BTvh%2ByFoECrvZKpv%2FVuGGLIA%3D%3D&branta_secret=c4ba0501-059e-459b-9b11-64d97f158291';
  const notFound = 'bitcoin:bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';

  test('on-chain address returns empty', async () => {
    const result = await service.verify(onChain);
    expect(result.status).toBe(VerifyStatus.Unknown);
  }, 15000);

  test('lightning returns payment', async () => {
    const result = await service.verify(lightning);
    expect(result.status).toBe(VerifyStatus.Match);
  }, 15000);

  test('branta on-chain returns payment', async () => {
    const result = await service.verify(brantaOnChain);
    expect(result.status).toBe(VerifyStatus.Match);
  }, 15000);

  test('branta lightning returns payment', async () => {
    const result = await service.verify(brantaLightning);
    expect(result.status).toBe(VerifyStatus.Match);
  }, 15000);

  test('branta unified returns payment', async () => {
    const result = await service.verify(brantaUnified);
    expect(result.status).toBe(VerifyStatus.Match);
  }, 15000);

  test('not found returns empty', async () => {
    const result = await service.verify(notFound);
    expect(result.status).toBe(VerifyStatus.Unknown);
  }, 15000);
});

describeLive('Staging', () => {
  const service = makeService(BrantaEnvironment.Staging);

  const onChain = 'bitcoin:bc1qgw3dzmhnyvcswc9r0v0z0ajtp8ulm4nuyeahwr';
  const bolt11 =
    'lightning:lnbc10u1p4w23tzpp50uc6g4020tt3ffp5xfpp83k0lcv2spytpymuupqrnsj0eth8jqgsdqhgfexzmn5vys8xarpva5kuecxq97zvuqsp5tj2a5fd84lhdddzfqz2lwmjqg7n9gp28yy5vtqd78muyzdt5tmsq9qypsqqcqpf6yv66fkcq609xzk0fcqx82hd7fsjhwrzj8xmq743v5lrtssrj95r94hyeumqeejgqvtxqy7ks7ec0uc5lc5zxg240xtwgzjtwkmh3aqqm8gyny';
  const brantaOnChain =
    'bitcoin:bc1qgw3dzmhnyvcswc9r0v0z0ajtp8ulm4nuyeahwr?branta_id=6SpYCe23r79x0t8rNvmjWqhrg8hen4xz%2FYSXhNJ9HLSYrTRPnm%2BSwAuf6NOKobnwE%2B3MQBNkyTnCtIWpKKX2E9ZUWVedig%3D%3D&branta_secret=05eb145d-b5cb-452a-9256-0bdfd9a15ffa';
  const ark = 'ark1qztwuhx7vpytv4dcfeqjsepx3kxstnarelmry2smrfdgt2dv87fas7gtqkk';
  const silentPayment =
    'sp1qqgste7k9hx0qftg6qmwlkqtwuy6cycyavzmzj85c6qdfhjdpdjtdgqjuexzk6murw56suy3e0rd2cgqvycxttddwsvgxe2usfpxumr70xc9pkqwv';
  // The docs example expires 2027-12-06. A Spark address is only an identity key, so it is never looked up.
  const sparkInvoice =
    'spark1pgssynwnuajy2r67vwxc9uur5zx5l6rnpx2k6mkk5nzdmxx35fve2u5gzf2ssqgjzqq6yjrrzlq8q54wj53nhqakktjz5r2ev4kxcmmhypmk7unvvssr5psgelzd9kqxrg5q5gpjqmynkf9y6x82r8g2ngsnyp9093l8ffk3d36ntnzax0k2ftg7egfqgqta0pqp5sqvrjekqrz3wket4dtskkx6dh6cqea7zmqhnej0yfn9ja0ak3cnh4cct87xns376p3ecu86tulkzd2yp5d25mmwvvzk44m790nrkfvpvwrd8jv';
  const sparkAddress = 'spark1pgssyuuuhnrrdjswal5c3s3rafw9w3y5dd4cjy3duxlf7hjzkp0rqx6dj6mrhu';
  const brantaUnified =
    'bitcoin:bc1q6745z6cy3u0k9nprurh3x804c4r7u3u8vxca2n?lightning=lnbc10u1p4w23tzpp5s6jc8gvun27un7g7q9kmh2vak78r83766heesd9fepa5s56hrpsqdqhgfexzmn5vys8xarpva5kuecxq97zvuqsp5gt4k9wwdgf85g066a05zrnlkh3jc2ng3mh9mw6yw7z03l4kmqzys9qypsqqcqpf7pk6xjfksy8sqhv24es2qgtp0e88wvt2gdv2zceealhjwh0memhzktgnfhdvzc9a6kt74w5jf5c8v9t20k38snawrgngr0sjw9a58fqqn9lwtq&branta_id=NxkrlFgIvGg6f8YZmFAf8qTUza8nXfn%2Bb9H3W7czFAo5Lp4cSpgRSmJgx7P9vaOYu7lkP6XXKvTshQfkXxxRrxJ%2BE7zdpA%3D%3D&branta_secret=6acf2637-511a-4b89-ba2c-f5914d7e669c';
  const notFound = 'bitcoin:bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';

  test('on-chain address returns empty', async () => {
    const result = await service.verify(onChain);
    expect(result.status).toBe(VerifyStatus.Unknown);
  }, 15000);

  test('bolt11 returns payment', async () => {
    const result = await service.verify(bolt11);
    expect(result.status).toBe(VerifyStatus.Match);
  }, 15000);

  test('branta on-chain returns payment', async () => {
    const result = await service.verify(brantaOnChain);
    expect(result.status).toBe(VerifyStatus.Match);
  }, 15000);

  test('ark returns payment', async () => {
    const result = await service.verify(ark);
    expect(result.status).toBe(VerifyStatus.Match);
  }, 15000);

  test('silent payment returns payment', async () => {
    const result = await service.verify(silentPayment);
    expect(result.status).toBe(VerifyStatus.Match);
  }, 15000);

  test('spark invoice returns payment', async () => {
    const result = await service.verify(sparkInvoice);
    expect(result.status).toBe(VerifyStatus.Match);
    if (result.status !== VerifyStatus.Match) return;
    expect(result.matchedDestinations.map((d) => d.type)).toEqual([DestinationType.SparkInvoice]);
    expect(result.matchedDestinations[0]!.value).toBe(sparkInvoice);
  }, 15000);

  test('uppercase spark invoice returns payment', async () => {
    const result = await service.verify(sparkInvoice.toUpperCase());
    expect(result.status).toBe(VerifyStatus.Match);
  }, 15000);

  test('spark address returns empty', async () => {
    const result = await service.verify(sparkAddress);
    expect(result.status).toBe(VerifyStatus.Unknown);
  }, 15000);

  test('branta unified returns payment', async () => {
    const result = await service.verify(brantaUnified);
    expect(result.status).toBe(VerifyStatus.Match);
  }, 15000);

  test('not found returns empty', async () => {
    const result = await service.verify(notFound);
    expect(result.status).toBe(VerifyStatus.Unknown);
  }, 15000);
});

// Shared-key brand examples from the docs (staging only). Both expire 2027-12-05 and need regenerating then.
// The brand is the main card and the publishing platform comes back as parentPlatform.
describeLive('Staging brands', () => {
  const service = makeService(BrantaEnvironment.Staging);

  const withLogo =
    'bitcoin:bc1qgw3dzmhnyvcswc9r0v0z0ajtp8ulm4nuyeahwr?branta_id=DKc5dg1kCGEdiIO27S4p2aVKOKL804Kv3p6BslsE52o7cZkJHQj0h3%2F96w11k%2BlReBoVQRdU5jAeLvlqBb7gIjxqfBS3Rw%3D%3D&branta_secret=83e36aa5-f69d-47a3-9a9a-e6297d670f6f';
  const nameOnly =
    'bitcoin:bc1qgw3dzmhnyvcswc9r0v0z0ajtp8ulm4nuyeahwr?branta_id=koSht6T6MwZACBxEBXrBLNP7jyhQe47B6NdpJgRr%2BdjKkMAcK7LKNcDU65Bi%2FcK26FiDQoe1CI2CVvBPeZj3GnaWMIS3%2Fg%3D%3D&branta_secret=cef631fe-6d2a-491c-8c90-811325276a7f';

  const onlyPayment = (result: VerifyResult) => {
    expect(result.status).toBe(VerifyStatus.Match);
    if (result.status !== VerifyStatus.Match) throw new Error('expected match');
    expect(result.payments).toHaveLength(1);
    return result.payments[0]!;
  };

  test('brand with a logo is the main card, with Branta as the parent', async () => {
    const payment = onlyPayment(await service.verify(withLogo));
    expect(payment.platform).toBe('Acme Coffee');
    expect(payment.platformLogoUrl).toMatch(/^https:\/\/staging\.guardrail\.branta\.pro\//);
    expect(payment.platformLogoLightUrl).toBeUndefined();
    expect(payment.parentPlatform?.name).toBe('Branta');
  }, 15000);

  test('brand with a name only has no logo and does not borrow the parent logo', async () => {
    const payment = onlyPayment(await service.verify(nameOnly));
    expect(payment.platform).toBe('Acme Tea');
    expect(payment.platformLogoUrl).toBeUndefined();
    expect(payment.platformLogoLightUrl).toBeUndefined();
    expect(payment.parentPlatform?.name).toBe('Branta');
  }, 15000);
});

// Stablecoin examples from the docs. The Solana examples expire 2027-12-01, the Tron examples
// 2027-12-02, and the TON and native ETH examples 2027-12-04. They need regenerating then. A match must bind exactly the token that was scanned.
type StablecoinExample = readonly [name: string, uri: string, type: DestinationType];
type NamedUri = readonly [name: string, uri: string];

const boundTypes = (result: VerifyResult): string[] =>
  result.status === VerifyStatus.Match ? result.matchedDestinations.map((destination) => destination.type ?? '') : [];

const productionStablecoinMatches: StablecoinExample[] = [
  ['Polygon USDC', 'ethereum:0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359@137/transfer?address=0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B&uint256=50000000&branta_id=wPgCMHPSn3EzQx%2FiqACRPU26PEcBpEJ2ciYRN3NZGLrWha%2FsCKQt7uRxn19ETJGuY6vI9XfgSfxtuXkC2h12RM71zVmhTw%3D%3D&branta_secret=6a4c565f-e8c5-4f93-9815-928916d31124', DestinationType.UsdcPolygon],
  ['Solana USDC', 'solana:H7yyW3Sf7DMRwpovc3DaAsJrkrZ7qxthwdxi45V1EgvA?spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=1&branta_id=QKTVUHUkTMdZchg7wfDeXvCJku6Z%2BKFJ4JFqsQL4Un4UNzhsZHoeFaCUuNPlVPFpNGzrIPkW%2FJ%2BGeWYAwhTzL7dF%2BaBE8huy&branta_secret=e374a8d9-7f55-4e43-b281-057df9a11c1a', DestinationType.UsdcSolana],
  ['Solana USDT', 'solana:DcMXDhhFJnoutz8oisA9XKUZRAarDVDqtpGjAcjxcQYL?spl-token=Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB&amount=1&branta_id=h%2B251iwiZcq5Nz3brjl72GVpZmPG%2B8BWPTM5gGRVamb3nl2%2B6vtNifJR92lxq7DuzRAPGkDTz0XF9EXHPpEGN%2B69RhybcJj2&branta_secret=a2b993f2-2c07-426d-9e32-8ca343b8382b', DestinationType.UsdtSolana],
  ['Tron USDT', 'tron:TBXSw8fM4jpQkGc6zZjsVABFpVN7UvXPdV?token=TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t&branta_id=fM8foOG94i%2BbBwS04LKo8S3RNXK%2FeHDQ6D5ynVumLn1Xg6%2FJF6h2Mv%2F4H7CKYG1w%2FkqPE7VCuRIG%2B3q35rg%3D&branta_secret=8a1e8a6c-8103-41ca-b70f-bcb241212bc1', DestinationType.UsdtTron],
];
const productionStablecoinTampered: NamedUri[] = [
  ['Tampered Polygon USDC', 'ethereum:0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359@137/transfer?address=0x2222222222222222222222222222222222222222&uint256=50000000&branta_id=wPgCMHPSn3EzQx%2FiqACRPU26PEcBpEJ2ciYRN3NZGLrWha%2FsCKQt7uRxn19ETJGuY6vI9XfgSfxtuXkC2h12RM71zVmhTw%3D%3D&branta_secret=6a4c565f-e8c5-4f93-9815-928916d31124'],
  ['Tampered Solana USDC', 'solana:DcMXDhhFJnoutz8oisA9XKUZRAarDVDqtpGjAcjxcQYL?spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=1&branta_id=QKTVUHUkTMdZchg7wfDeXvCJku6Z%2BKFJ4JFqsQL4Un4UNzhsZHoeFaCUuNPlVPFpNGzrIPkW%2FJ%2BGeWYAwhTzL7dF%2BaBE8huy&branta_secret=e374a8d9-7f55-4e43-b281-057df9a11c1a'],
  ['Tampered Solana USDT', 'solana:H7yyW3Sf7DMRwpovc3DaAsJrkrZ7qxthwdxi45V1EgvA?spl-token=Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB&amount=1&branta_id=h%2B251iwiZcq5Nz3brjl72GVpZmPG%2B8BWPTM5gGRVamb3nl2%2B6vtNifJR92lxq7DuzRAPGkDTz0XF9EXHPpEGN%2B69RhybcJj2&branta_secret=a2b993f2-2c07-426d-9e32-8ca343b8382b'],
  ['Tampered Tron USDT', 'tron:TD5gsCwxykWsLN9aPrq2TAfNjByuZKYp4E?token=TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t&branta_id=fM8foOG94i%2BbBwS04LKo8S3RNXK%2FeHDQ6D5ynVumLn1Xg6%2FJF6h2Mv%2F4H7CKYG1w%2FkqPE7VCuRIG%2B3q35rg%3D&branta_secret=8a1e8a6c-8103-41ca-b70f-bcb241212bc1'],
];
const productionStablecoinUnknown: NamedUri[] = [
  ['Bare 0x', '0x278297528c32eCa01295B0d2135984d3442ec963'],
  ['Bare Solana address', 'H7yyW3Sf7DMRwpovc3DaAsJrkrZ7qxthwdxi45V1EgvA'],
  ['Bare Tron address', 'TBXSw8fM4jpQkGc6zZjsVABFpVN7UvXPdV'],
];

const stagingStablecoinMatches: StablecoinExample[] = [
  ['Polygon USDT', 'ethereum:0xc2132d05d31c914a87c6611c10748aeb04b58e8f@137/transfer?address=0x278297528c32eCa01295B0d2135984d3442ec963&uint256=50000000&branta_id=4WYE9J4TjNitdX7AL%2Fw7frpYdKGwSKHCS5zpFXl%2FlQGwpsQi4%2Fgv5MxgujPFzYMbIKqg2rtyYGpzJCllEA6Qudbi7lLkiA%3D%3D&branta_secret=c0fab1ee-1526-4efa-b991-9ee138a44cd2', DestinationType.UsdtPolygon],
  ['Polygon USDC', 'ethereum:0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359@137/transfer?address=0xAb5801a7D398351b8bE11C439e05C5B3259aeC9B&uint256=50000000&branta_id=8rnGGWZcg%2Fg3He1OK6yZ6OLOEyusldwIDaoPImRzWjoUGguyXKotuF8ZlGbCZN9TRqx3PdXjvHDdwffdVvIZxmZ00xJvxA%3D%3D&branta_secret=0515039f-2c31-4467-b62a-4e919079a44e', DestinationType.UsdcPolygon],
  ['Ethereum USDT', 'ethereum:0xdAC17F958D2ee523a2206206994597C13D831ec7@1/transfer?address=0xBF5550253939187432Ef4dccE8089765d3DCb47f&uint256=1000000&branta_id=hEdYLfbK2EqIn7Sj3Z7o6MVOcwOtPmA9eup2Xt3b58MzqVmu5RnLKh1WcEn5086MgRznzA7vtdw04YpQo9%2BJPzDATs7MGQ%3D%3D&branta_secret=a8065c37-6728-487e-b94a-58990fa494f4', DestinationType.UsdtEthereum],
  ['Ethereum USDC', 'ethereum:0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48@1/transfer?address=0x1111111111111111111111111111111111111112&uint256=1000000&branta_id=kZfmySkTUMNBaltxtHmPwulVBnXTWhPTV%2ByvgbwciaikaJNobP%2BQSO5lnxnhWPp1QiULnzas%2Brh%2FYCZSMotBN2lmbPDI5A%3D%3D&branta_secret=3e8ba7a8-f7b2-4ec5-bd78-aced1e2ec747', DestinationType.UsdcEthereum],
  ['BNB USDT', 'ethereum:0x55d398326f99059fF775485246999027B3197955@56/transfer?address=0x1111111111111111111111111111111111111113&uint256=1000000000000000000&branta_id=mkuZIr%2BgINAnuduVhc5cj5N3%2FlmqYKntp28Vl4MyEkmI%2F%2BgXFuJ3qCT4TJq4js2UkYVWQMCSa7%2Bc15%2BPqv13ncsqx9daEA%3D%3D&branta_secret=15a81c25-62dc-4dc9-8c45-4aa7965235a1', DestinationType.UsdtBsc],
  ['BNB USDC', 'ethereum:0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d@56/transfer?address=0x1111111111111111111111111111111111111114&uint256=1000000000000000000&branta_id=lnOeOCF%2BtcA3WPbDLiKThwXQjGwKXRnKleDRo7vLEpRyvfeb%2BNvH9FIFXv2lppn39%2Bi%2For1aMtA%2F814DjFAg0sH2hARAzw%3D%3D&branta_secret=0edd3453-4249-4d54-aa06-5329b6d506c7', DestinationType.UsdcBsc],
  ['Base USDT', 'ethereum:0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2@8453/transfer?address=0x1111111111111111111111111111111111111115&uint256=1000000&branta_id=vBvqB0uhBi6objCfmXR%2B4cvofi%2FSwC08%2BCANwZrDPFVKfTg24qBWk6xuBoPifgofkUkK8q3n3a3Djh9nb%2Bh%2B8%2FaC%2Bh%2FjVw%3D%3D&branta_secret=5f204ca2-8c06-47ee-b339-8df769ec4988', DestinationType.UsdtBase],
  ['Base USDC', 'ethereum:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913@8453/transfer?address=0x1111111111111111111111111111111111111116&uint256=1000000&branta_id=4y98sndEJvATBQawsOIcank8PyVpdUhfk2X4Z7FTok6P%2BdsOZE7xY%2F%2FiIbmYFMnEwbLN%2BdcKcX0ipyFg3jKEQcb3zB%2F8XA%3D%3D&branta_secret=82af0fe5-14ce-400d-8a66-22c8bc9f2af8', DestinationType.UsdcBase],
  ['Arbitrum USDT', 'ethereum:0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9@42161/transfer?address=0x1111111111111111111111111111111111111117&uint256=1000000&branta_id=mfFg02EOgLqYr8LHE%2FFUrNtHKsHbKG2qIx8flxggEoYZiYELfgMu67F2BdBsPi9HLQ6PtJPm%2FATA4GxOps2Fgby9jpe1Hg%3D%3D&branta_secret=53d713ad-f65e-4af1-b83c-b9f46500c0d5', DestinationType.UsdtArbitrum],
  ['Arbitrum USDC', 'ethereum:0xaf88d065e77c8cC2239327C5EDb3A432268e5831@42161/transfer?address=0x1111111111111111111111111111111111111118&uint256=1000000&branta_id=SFlYfTXtcslM7BM07KJYow6YzeoijFMpQAsesIRDbphUzXsaHggmMximxaWhv178SssuaxhbDrqHk5KJAqKXqfwKegFpbQ%3D%3D&branta_secret=e7d829e9-18da-4831-aba7-678645e22c95', DestinationType.UsdcArbitrum],
  ['Solana USDC', 'solana:H7yyW3Sf7DMRwpovc3DaAsJrkrZ7qxthwdxi45V1EgvA?spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=1&branta_id=1hcPwW0XevzHtnYOhdFw0AHlAOAVq54M5XrasR5t1uMngeqvm9cX6LJ%2FOZMOAuj3mVQbJjByWAYk%2BpRj%2FGbL2oPUq1hBOaRx&branta_secret=18fc5035-d9ba-40b8-a488-91e57e30d6c8', DestinationType.UsdcSolana],
  ['Solana USDT', 'solana:DcMXDhhFJnoutz8oisA9XKUZRAarDVDqtpGjAcjxcQYL?spl-token=Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB&amount=1&branta_id=vk1kLGXiz5%2F%2BzcEW8m%2FFgYIwk3J8Sb33iip%2Bra2gAjMIubRpxO039LmRYVhxiTRsXOHFoWcNTNNEeKvAd4CHOPmF0Dxb9VOk&branta_secret=0dbbefdb-241a-465f-9292-9f6ff5373ca0', DestinationType.UsdtSolana],
  ['Tron USDT', 'tron:TBXSw8fM4jpQkGc6zZjsVABFpVN7UvXPdV?token=TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t&branta_id=wXFtIbtQ2Ld8ZMi4kJjdvju3HQboo%2FqvtYRHXobJPWtpb6XcqSftSezRaostYsNMvcv8U0Bw5MWMS4T9F1o%3D&branta_secret=d655f3dd-05d3-42b4-ae2f-51d550b86272', DestinationType.UsdtTron],
  ['TON USDT', 'ton://transfer/EQDtFpEwcFAEcRe5mLVh2N6C0y-_tur3BYOM93pEZPw390by?jetton=EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs&branta_id=1gVqK%2BJEduLueAPOVVn%2FLwcfANIiPdU%2BhmruYrQcyHEPADC7oo%2BBOrJHQ6QUkekzakpKTtawdnGK4eR5GaNKndooVd2qbR2eOpC5tg%3D%3D&branta_secret=196d0478-3b6f-4214-84e6-3d01786bd367', DestinationType.UsdtTon],
  ['Native ETH', 'ethereum:0x278297528c32eCa01295B0d2135984d3442ec963@1?value=10000000000000000&branta_id=5S1FWw40XxU%2FX05OI53OqGfKyOMJnLg6qqMqfCB8M8Bc1a%2B6FXhuKSeEcwr5S5w9LSGhoQqD%2FQN7NGNIeUYi%2FGU0HfpH7w%3D%3D&branta_secret=fd040b80-ffee-4407-ac47-2265b230e5cc', DestinationType.EthEthereum],
];
const stagingStablecoinTampered: NamedUri[] = [
  ['Tampered Polygon USDT', 'ethereum:0xc2132d05d31c914a87c6611c10748aeb04b58e8f@137/transfer?address=0x2222222222222222222222222222222222222222&uint256=50000000&branta_id=4WYE9J4TjNitdX7AL%2Fw7frpYdKGwSKHCS5zpFXl%2FlQGwpsQi4%2Fgv5MxgujPFzYMbIKqg2rtyYGpzJCllEA6Qudbi7lLkiA%3D%3D&branta_secret=c0fab1ee-1526-4efa-b991-9ee138a44cd2'],
  ['Tampered Ethereum USDT', 'ethereum:0xdAC17F958D2ee523a2206206994597C13D831ec7@1/transfer?address=0x2222222222222222222222222222222222222222&uint256=1000000&branta_id=hEdYLfbK2EqIn7Sj3Z7o6MVOcwOtPmA9eup2Xt3b58MzqVmu5RnLKh1WcEn5086MgRznzA7vtdw04YpQo9%2BJPzDATs7MGQ%3D%3D&branta_secret=a8065c37-6728-487e-b94a-58990fa494f4'],
  ['Tampered BNB USDT', 'ethereum:0x55d398326f99059fF775485246999027B3197955@56/transfer?address=0x2222222222222222222222222222222222222222&uint256=1000000000000000000&branta_id=mkuZIr%2BgINAnuduVhc5cj5N3%2FlmqYKntp28Vl4MyEkmI%2F%2BgXFuJ3qCT4TJq4js2UkYVWQMCSa7%2Bc15%2BPqv13ncsqx9daEA%3D%3D&branta_secret=15a81c25-62dc-4dc9-8c45-4aa7965235a1'],
  ['Tampered Base USDT', 'ethereum:0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2@8453/transfer?address=0x2222222222222222222222222222222222222222&uint256=1000000&branta_id=vBvqB0uhBi6objCfmXR%2B4cvofi%2FSwC08%2BCANwZrDPFVKfTg24qBWk6xuBoPifgofkUkK8q3n3a3Djh9nb%2Bh%2B8%2FaC%2Bh%2FjVw%3D%3D&branta_secret=5f204ca2-8c06-47ee-b339-8df769ec4988'],
  ['Tampered Arbitrum USDT', 'ethereum:0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9@42161/transfer?address=0x2222222222222222222222222222222222222222&uint256=1000000&branta_id=mfFg02EOgLqYr8LHE%2FFUrNtHKsHbKG2qIx8flxggEoYZiYELfgMu67F2BdBsPi9HLQ6PtJPm%2FATA4GxOps2Fgby9jpe1Hg%3D%3D&branta_secret=53d713ad-f65e-4af1-b83c-b9f46500c0d5'],
  ['Tampered Solana USDC', 'solana:DcMXDhhFJnoutz8oisA9XKUZRAarDVDqtpGjAcjxcQYL?spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&amount=1&branta_id=1hcPwW0XevzHtnYOhdFw0AHlAOAVq54M5XrasR5t1uMngeqvm9cX6LJ%2FOZMOAuj3mVQbJjByWAYk%2BpRj%2FGbL2oPUq1hBOaRx&branta_secret=18fc5035-d9ba-40b8-a488-91e57e30d6c8'],
  ['Tampered Solana USDT', 'solana:H7yyW3Sf7DMRwpovc3DaAsJrkrZ7qxthwdxi45V1EgvA?spl-token=Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB&amount=1&branta_id=vk1kLGXiz5%2F%2BzcEW8m%2FFgYIwk3J8Sb33iip%2Bra2gAjMIubRpxO039LmRYVhxiTRsXOHFoWcNTNNEeKvAd4CHOPmF0Dxb9VOk&branta_secret=0dbbefdb-241a-465f-9292-9f6ff5373ca0'],
  ['Tampered Tron USDT', 'tron:TD5gsCwxykWsLN9aPrq2TAfNjByuZKYp4E?token=TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t&branta_id=wXFtIbtQ2Ld8ZMi4kJjdvju3HQboo%2FqvtYRHXobJPWtpb6XcqSftSezRaostYsNMvcv8U0Bw5MWMS4T9F1o%3D&branta_secret=d655f3dd-05d3-42b4-ae2f-51d550b86272'],
  ['Tampered TON USDT', 'ton://transfer/UQDYzZmfsrGzhObKJUw4gzdeIxEai3jAFbiGKGwxvxHinf4K?jetton=EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs&branta_id=1gVqK%2BJEduLueAPOVVn%2FLwcfANIiPdU%2BhmruYrQcyHEPADC7oo%2BBOrJHQ6QUkekzakpKTtawdnGK4eR5GaNKndooVd2qbR2eOpC5tg%3D%3D&branta_secret=196d0478-3b6f-4214-84e6-3d01786bd367'],
  ['Tampered Native ETH', 'ethereum:0x2222222222222222222222222222222222222222@1?value=10000000000000000&branta_id=5S1FWw40XxU%2FX05OI53OqGfKyOMJnLg6qqMqfCB8M8Bc1a%2B6FXhuKSeEcwr5S5w9LSGhoQqD%2FQN7NGNIeUYi%2FGU0HfpH7w%3D%3D&branta_secret=fd040b80-ffee-4407-ac47-2265b230e5cc'],
];
const stagingStablecoinUnknown: NamedUri[] = [
  ['Bare 0x', '0x278297528c32eCa01295B0d2135984d3442ec963'],
  ['Bare Solana address', 'H7yyW3Sf7DMRwpovc3DaAsJrkrZ7qxthwdxi45V1EgvA'],
  ['Bare Tron address', 'TBXSw8fM4jpQkGc6zZjsVABFpVN7UvXPdV'],
  ['Tron USDT without Branta', 'tron:TBXSw8fM4jpQkGc6zZjsVABFpVN7UvXPdV?token=TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'],
  ['Tron without token', 'tron:TBXSw8fM4jpQkGc6zZjsVABFpVN7UvXPdV?branta_id=wXFtIbtQ2Ld8ZMi4kJjdvju3HQboo%2FqvtYRHXobJPWtpb6XcqSftSezRaostYsNMvcv8U0Bw5MWMS4T9F1o%3D&branta_secret=d655f3dd-05d3-42b4-ae2f-51d550b86272'],
  ['Bare TON address', 'EQDtFpEwcFAEcRe5mLVh2N6C0y-_tur3BYOM93pEZPw390by'],
  ['TON USDT without Branta', 'ton://transfer/EQDtFpEwcFAEcRe5mLVh2N6C0y-_tur3BYOM93pEZPw390by?jetton=EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs'],
  ['TON without jetton', 'ton://transfer/EQDtFpEwcFAEcRe5mLVh2N6C0y-_tur3BYOM93pEZPw390by?branta_id=1gVqK%2BJEduLueAPOVVn%2FLwcfANIiPdU%2BhmruYrQcyHEPADC7oo%2BBOrJHQ6QUkekzakpKTtawdnGK4eR5GaNKndooVd2qbR2eOpC5tg%3D%3D&branta_secret=196d0478-3b6f-4214-84e6-3d01786bd367'],
  ['Bare ETH address', '0x278297528c32eCa01295B0d2135984d3442ec963'],
  ['Native ETH without Branta', 'ethereum:0x278297528c32eCa01295B0d2135984d3442ec963@1?value=10000000000000000'],
  ['Native ETH without chain id', 'ethereum:0x278297528c32eCa01295B0d2135984d3442ec963?value=10000000000000000&branta_id=5S1FWw40XxU%2FX05OI53OqGfKyOMJnLg6qqMqfCB8M8Bc1a%2B6FXhuKSeEcwr5S5w9LSGhoQqD%2FQN7NGNIeUYi%2FGU0HfpH7w%3D%3D&branta_secret=fd040b80-ffee-4407-ac47-2265b230e5cc'],
  ['Native ETH with an address param', 'ethereum:0x278297528c32eCa01295B0d2135984d3442ec963@1?address=0x2222222222222222222222222222222222222222&value=10000000000000000&branta_id=5S1FWw40XxU%2FX05OI53OqGfKyOMJnLg6qqMqfCB8M8Bc1a%2B6FXhuKSeEcwr5S5w9LSGhoQqD%2FQN7NGNIeUYi%2FGU0HfpH7w%3D%3D&branta_secret=fd040b80-ffee-4407-ac47-2265b230e5cc'],
];

const describeStablecoins = (
  label: string,
  environment: BrantaEnvironment,
  matches: StablecoinExample[],
  tampered: NamedUri[],
  unknown: NamedUri[],
) =>
  describeLive(label, () => {
    const service = makeService(environment);

    test.each(matches)('%s returns a match bound to its own token', async (_name, uri, type) => {
      const result = await service.verify(uri);
      expect(result.status).toBe(VerifyStatus.Match);
      expect(boundTypes(result)).toEqual([type]);
    }, 15000);

    test.each(tampered)('%s with a swapped recipient returns tampered', async (_name, uri) => {
      const result = await service.verify(uri);
      expect(result.status).toBe(VerifyStatus.Tampered);
      expect(result.verifyUrl).not.toContain('#k-');
    }, 15000);

    test.each(unknown)('%s returns unknown', async (_name, uri) => {
      const result = await service.verify(uri);
      expect(result.status).toBe(VerifyStatus.Unknown);
    }, 15000);
  });

describeStablecoins(
  'Production stablecoins',
  BrantaEnvironment.Production,
  productionStablecoinMatches,
  productionStablecoinTampered,
  productionStablecoinUnknown,
);
describeStablecoins(
  'Staging stablecoins and native ETH',
  BrantaEnvironment.Staging,
  stagingStablecoinMatches,
  stagingStablecoinTampered,
  stagingStablecoinUnknown,
);
