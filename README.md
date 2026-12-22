# @branta-ops/branta

JavaScript SDK for [Branta](https://developer.branta.pro). ESM only.

Status handling and parent platforms are in the [developer docs](https://developer.branta.pro).

## Install

```bash
npm i @branta-ops/branta
```

Requires Node 20 or newer. The SDK uses the global `fetch` and `AbortSignal`, and the Web Crypto API (runtimes without it, such as React Native or a browser on HTTP, pass a `crypto` option). CI runs the tests on Node 20, 22 and 24.

## Send

Pass the scanned QR or pasted text through unchanged.

```ts
import { BrantaEnvironment, BrantaService } from "@branta-ops/branta";

const service = new BrantaService({
  environment: BrantaEnvironment.Production,
});

const result = await service.verify(input);

switch (result.status) {
  case "match":
    // verified: result.payments, result.matchedDestinations, result.verifyUrl
    break;
  case "unknown":
    break;
  case "tampered":
    break;
  case "incomplete":
    break;
}
```

What to show for each status: [Send](https://developer.branta.pro/setup/send). What produces each status: [Status rules](https://developer.branta.pro/setup/send/status-rules).

A missing crypto implementation throws `crypto_unavailable`.

Each HTTP call stops waiting after 30 seconds. Set `timeoutMs` (milliseconds) in the `BrantaService` options to change that. A lookup that times out is `incomplete`. `addPayment` that times out throws.

## Receive

Hold the API key server-side. New keys start with `branta_live_` (production) or `branta_staging_` (staging). If the key's prefix does not match the `environment` you set, `addPayment` throws `api_key_wrong_environment` before sending anything, and `isApiKeyValid` returns `false`. Keys issued before prefixes existed have none and are not checked.

```ts
import {
  BrantaEnvironment,
  BrantaService,
  DestinationType,
  PaymentBuilder,
} from "@branta-ops/branta";

const service = new BrantaService({
  environment: BrantaEnvironment.Production,
  apiKey: "<api-key>",
});

const payment = new PaymentBuilder()
  .setDescription("Invoice #12345")
  .addDestination("bc1q…", DestinationType.BitcoinAddress)
  .setTtl(600) // seconds
  .build();

const { payment: created, secret, verifyUrl } = await service.addPayment(payment);
const brantaId = created.destinations[0].value;
// Store secret with the invoice. Put branta_id and branta_secret on the QR.
// branta_id is brantaId, URL-encoded. Link the sender to verifyUrl.
```

`addPayment` accepts the types on [Destination types](https://developer.branta.pro/destination-types).

### Brand

A shared-key platform tags a payment with the payee's brand: a name plus optional logo URLs.

```ts
const payment = new PaymentBuilder()
  .addDestination("bc1q…", DestinationType.BitcoinAddress)
  .setBrand("Acme", "https://acme.example/logo.png", "https://acme.example/logo-light.png")
  .build();
```

### HMAC signing

Create a Secret in Guardrail and pass it as `hmacSecret`. The service signs each `addPayment`. Keep it server-side. See [HMAC signing](https://developer.branta.pro/setup/receive/hmac-signing).

```ts
const service = new BrantaService({
  environment: BrantaEnvironment.Production,
  apiKey: "<api-key>",
  hmacSecret: "<secret>",
});
```

## Crypto

Browsers on HTTPS: nothing to do.

Browsers on HTTP, or React Native / Expo: pass `crypto`, and use `service.createPaymentBuilder()` instead of `new PaymentBuilder()`.

**React Native / Expo** — `@noble`:

```bash
npm i @noble/hashes @noble/ciphers
```

```ts
import { BrantaEnvironment, BrantaService, createNobleCryptoProvider } from "@branta-ops/branta";
import { sha256 } from "@noble/hashes/sha2.js";
import { hmac } from "@noble/hashes/hmac.js";
import { gcm } from "@noble/ciphers/aes.js";
import { randomBytes } from "@noble/hashes/utils.js";

const service = new BrantaService({
  environment: BrantaEnvironment.Production,
  crypto: createNobleCryptoProvider({ sha256, hmac, gcm, randomBytes }),
});
```

**Browser on HTTP** — `@peculiar/webcrypto`:

```bash
npm i @peculiar/webcrypto
```

```ts
import { Crypto } from "@peculiar/webcrypto";
import { BrantaEnvironment, BrantaService } from "@branta-ops/branta";

const service = new BrantaService({
  environment: BrantaEnvironment.Production,
  crypto: new Crypto(),
});
```

## Upgrading from 4.x

5.0 has four breaking changes. Nothing else in the public API changed, and the wire format is the same.

1. **Node 20 or newer.** `package.json` now sets `engines.node` to `>=20`. npm warns on an older Node, and fails if `engine-strict` is on.
2. **`childPlatform` is gone.** Replace `setChildPlatform(...)` with `setBrand(...)`, and read `Payment.brand` instead of `Payment.childPlatform`. The SDK no longer reads `child_platform` from a response.
3. **New API hosts.** `BrantaEnvironment.Production` and `Staging` now use `https://api.branta.pro` and `https://api.staging.branta.pro`. If you allow-list outbound hosts, add them. If you sign requests yourself, sign the host you send to. `verifyUrl` and hosted logo URLs carry the new host. The old hosts keep serving the API.
4. **API keys are checked against the environment.** A key that starts with `branta_live_`, `branta_staging_` or `branta_dev_` must match the `environment` you set. A mismatch makes `addPayment` throw `api_key_wrong_environment` and `isApiKeyValid` return `false`, with no request sent. Keys without a prefix are not checked. Use a production key with `Production` and a staging key with `Staging`.

New and optional: `timeoutMs` in the `BrantaService` options, and `types` now comes first in `exports`.

[Changelog](CHANGELOG.md)
