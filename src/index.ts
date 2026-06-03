import Stripe from "stripe";

/**
 * Options for {@link verifyStripeWebhook}.
 */
export interface VerifyStripeWebhookOptions {
  /**
   * The incoming request. In the Next.js App Router this is the standard
   * `Request` (a.k.a. `NextRequest`) passed to a route handler. It is used to
   * read the Stripe signature header when one is not supplied explicitly.
   */
  request: Request;

  /**
   * The raw, unparsed request body. Stripe signature verification operates on
   * the exact bytes that were sent, so this must be the raw payload (for
   * example the result of `Buffer.from(await request.arrayBuffer())`) and not a
   * parsed or re-serialized object.
   */
  rawBody: Buffer | string;

  /**
   * The webhook signing secret, typically read from
   * `process.env.STRIPE_WEBHOOK_SECRET`.
   */
  webhookSecret: string;

  /**
   * The value of the `Stripe-Signature` header. Optional — when omitted it is
   * read from {@link request}.
   */
  signature?: string | null;

  /**
   * An existing Stripe client to reuse. When omitted a new client is created
   * internally. Only the `webhooks.constructEvent` method is used, so the
   * client requires no API key for verification.
   */
  stripe?: Stripe;
}

/** The header Stripe uses to carry the webhook signature. */
const STRIPE_SIGNATURE_HEADER = "stripe-signature";

/**
 * Verify the authenticity of an incoming Stripe webhook and return the parsed
 * event.
 *
 * This wraps the official `stripe` package's `webhooks.constructEvent`, which
 * validates the `Stripe-Signature` header against the raw request body using
 * your webhook signing secret. If the signature is missing, malformed, or does
 * not match, this function throws (a `Stripe.errors.StripeSignatureVerificationError`
 * for signature failures).
 *
 * @param options See {@link VerifyStripeWebhookOptions}.
 * @returns The verified {@link Stripe.Event}.
 * @throws If the signature header is absent or verification fails.
 *
 * @example
 * ```ts
 * const event = verifyStripeWebhook({
 *   request,
 *   rawBody: Buffer.from(await request.arrayBuffer()),
 *   webhookSecret: process.env.STRIPE_WEBHOOK_SECRET!,
 * });
 * ```
 */
export function verifyStripeWebhook(
  options: VerifyStripeWebhookOptions
): Stripe.Event {
  const { request, rawBody, webhookSecret } = options;

  if (!webhookSecret) {
    throw new Error(
      "verifyStripeWebhook: a webhook secret is required (set STRIPE_WEBHOOK_SECRET)."
    );
  }

  const signature =
    options.signature ?? request.headers.get(STRIPE_SIGNATURE_HEADER);

  if (!signature) {
    throw new Error(
      `verifyStripeWebhook: missing "${STRIPE_SIGNATURE_HEADER}" header.`
    );
  }

  const stripe = options.stripe ?? new Stripe(webhookSecret);

  return stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
}

export default verifyStripeWebhook;
