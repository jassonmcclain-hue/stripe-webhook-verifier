# @homidu/stripe-webhook-verifier

A tiny, dependency-light helper for verifying [Stripe](https://stripe.com) webhook
signatures inside [Next.js](https://nextjs.org) **App Router** route handlers.

Stripe signs every webhook with a secret and sends the signature in the
`Stripe-Signature` header. To trust an incoming event you must verify that
signature against the **raw** request body. This package wraps the official
`stripe` SDK's `webhooks.constructEvent` so you get a single, well-typed call
that returns the verified event or throws.

## Features

- Verifies the `Stripe-Signature` header against the raw request body.
- Returns a fully typed `Stripe.Event`.
- Reads the signature header from the request automatically (or pass it in).
- No framework lock-in beyond the standard Web `Request`.

## Installation

```bash
npm install @homidu/stripe-webhook-verifier stripe
```

`stripe` is a **peer dependency**, so install it alongside this package. Any
Stripe SDK version `>=12` works.

## Environment variables

Set your webhook signing secret. You can find it in the Stripe Dashboard under
**Developers → Webhooks → (your endpoint) → Signing secret**, or from the Stripe
CLI when running `stripe listen`.

```bash
# .env.local
STRIPE_WEBHOOK_SECRET=whsec_xxxxxxxxxxxxxxxxxxxxxxxx
```

> Never commit your real secret. Keep it in `.env.local` (which Next.js ignores
> by default) or your hosting provider's secret manager.

## Usage (Next.js App Router)

Create a route handler and pass it the request, the raw body, and your signing
secret. **The body must be read as raw bytes** — do not call `request.json()`,
because re-serializing the payload changes the bytes and breaks verification.

```ts
// app/api/webhooks/stripe/route.ts
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { verifyStripeWebhook } from "@homidu/stripe-webhook-verifier";

// Ensure the handler runs on the Node.js runtime (Stripe's SDK needs it).
export const runtime = "nodejs";

export async function POST(request: Request) {
  let event: Stripe.Event;

  try {
    // Read the exact bytes Stripe sent — required for signature verification.
    const rawBody = Buffer.from(await request.arrayBuffer());

    event = verifyStripeWebhook({
      request,
      rawBody,
      webhookSecret: process.env.STRIPE_WEBHOOK_SECRET!,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid signature";
    console.error("Stripe webhook verification failed:", message);
    return NextResponse.json({ error: message }, { status: 400 });
  }

  // The event is now verified and safe to act on.
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      // Fulfill the order, provision access, etc.
      console.log("Checkout completed:", session.id);
      break;
    }
    case "payment_intent.succeeded": {
      const intent = event.data.object as Stripe.PaymentIntent;
      console.log("Payment succeeded:", intent.id);
      break;
    }
    default:
      console.log(`Unhandled event type: ${event.type}`);
  }

  // Acknowledge receipt so Stripe stops retrying.
  return NextResponse.json({ received: true });
}
```

### Passing the signature explicitly

By default the signature is read from the request's `Stripe-Signature` header.
If you already have it, pass it directly:

```ts
const event = verifyStripeWebhook({
  request,
  rawBody,
  webhookSecret: process.env.STRIPE_WEBHOOK_SECRET!,
  signature: request.headers.get("stripe-signature"),
});
```

### Reusing a Stripe client

If you already construct a Stripe client elsewhere, pass it in to avoid creating
a new one per request:

```ts
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

const event = verifyStripeWebhook({ request, rawBody, webhookSecret, stripe });
```

## API

### `verifyStripeWebhook(options): Stripe.Event`

| Option          | Type               | Required | Description                                                                |
| --------------- | ------------------ | -------- | -------------------------------------------------------------------------- |
| `request`       | `Request`          | Yes      | The incoming request; used to read the signature header when not supplied. |
| `rawBody`       | `Buffer \| string` | Yes      | The raw, unparsed request body bytes.                                      |
| `webhookSecret` | `string`           | Yes      | Your webhook signing secret (e.g. `process.env.STRIPE_WEBHOOK_SECRET`).    |
| `signature`     | `string \| null`   | No       | The `Stripe-Signature` value. Read from `request` when omitted.            |
| `stripe`        | `Stripe`           | No       | An existing Stripe client to reuse instead of creating one internally.     |

Returns the verified `Stripe.Event`. Throws if the signature header is missing
or verification fails (a `Stripe.errors.StripeSignatureVerificationError` for
signature mismatches).

## License

[MIT](./LICENSE)
