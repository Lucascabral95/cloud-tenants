import { Injectable } from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";

export type StripeCheckoutSession = {
  id: string;
  url: string | null;
  customer: string | null;
  subscription: string | null;
  client_reference_id: string | null;
  metadata: Record<string, string> | null;
  mode: string;
  payment_status: string | null;
  status: string | null;
};

export type StripeSubscription = {
  id: string;
  customer: string | null;
  status: string;
  current_period_start: number | null;
  current_period_end: number | null;
  canceled_at: number | null;
  items: {
    data: Array<{
      price: {
        id: string;
      } | null;
    }>;
  };
  metadata: Record<string, string> | null;
};

export type StripeInvoice = {
  id: string;
  customer: string | null;
  subscription: string | null;
  number: string | null;
  currency: string;
  status: string | null;
  amount_due: number;
  amount_paid: number;
  subtotal: number;
  tax: number | null;
  total: number;
  created: number;
  due_date: number | null;
  payment_intent: string | null;
  status_transitions: {
    paid_at: number | null;
  } | null;
  metadata: Record<string, string> | null;
  subscription_details?: {
    metadata?: Record<string, string> | null;
  } | null;
};

export type StripeWebhookEvent = {
  id: string;
  type: string;
  data: {
    object: StripeCheckoutSession | StripeSubscription | StripeInvoice | Record<string, unknown>;
  };
};

export type StripeCheckoutSessionInput = {
  priceId: string;
  tenantId: string;
  targetPlanCode: string;
  changedBy: string;
  customerEmail: string | null;
  stripeCustomerId: string | null;
  successUrl: string;
  cancelUrl: string;
  idempotencyKey: string;
};

@Injectable()
export class StripeClient {
  private readonly apiBaseUrl = "https://api.stripe.com/v1";

  async createCheckoutSession(input: StripeCheckoutSessionInput): Promise<StripeCheckoutSession> {
    const params: Record<string, string> = {
      mode: "subscription",
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      client_reference_id: input.tenantId,
      "line_items[0][price]": input.priceId,
      "line_items[0][quantity]": "1",
      "metadata[tenant_id]": input.tenantId,
      "metadata[target_plan_code]": input.targetPlanCode,
      "metadata[changed_by]": input.changedBy,
      "metadata[idempotency_key]": input.idempotencyKey,
      "subscription_data[metadata][tenant_id]": input.tenantId,
      "subscription_data[metadata][target_plan_code]": input.targetPlanCode,
      "subscription_data[metadata][changed_by]": input.changedBy,
      "subscription_data[metadata][idempotency_key]": input.idempotencyKey
    };

    if (input.stripeCustomerId) {
      params.customer = input.stripeCustomerId;
    } else if (input.customerEmail) {
      params.customer_email = input.customerEmail;
    }

    return this.postForm<StripeCheckoutSession>(
      "/checkout/sessions",
      params,
      `billing-checkout:${input.idempotencyKey}`
    );
  }

  async createPortalSession(input: {
    stripeCustomerId: string;
    returnUrl: string;
    idempotencyKey: string;
  }): Promise<{ id: string; url: string }> {
    return this.postForm<{ id: string; url: string }>(
      "/billing_portal/sessions",
      {
        customer: input.stripeCustomerId,
        return_url: input.returnUrl
      },
      `billing-portal:${input.idempotencyKey}`
    );
  }

  async retrieveSubscription(subscriptionId: string): Promise<StripeSubscription> {
    return this.get<StripeSubscription>(`/subscriptions/${encodeURIComponent(subscriptionId)}`);
  }

  constructWebhookEvent(rawBody: Buffer, signatureHeader: string, webhookSecret: string): StripeWebhookEvent {
    verifyStripeSignature(rawBody, signatureHeader, webhookSecret);
    try {
      return JSON.parse(rawBody.toString("utf8")) as StripeWebhookEvent;
    } catch {
      throw new Error("Stripe webhook payload is invalid JSON");
    }
  }

  private async postForm<T>(path: string, params: Record<string, string>, idempotencyKey: string): Promise<T> {
    const secretKey = requiredEnv("STRIPE_SECRET_KEY");
    const response = await fetch(`${this.apiBaseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": idempotencyKey
      },
      body: new URLSearchParams(params)
    });

    return readStripeResponse<T>(response);
  }

  private async get<T>(path: string): Promise<T> {
    const secretKey = requiredEnv("STRIPE_SECRET_KEY");
    const response = await fetch(`${this.apiBaseUrl}${path}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secretKey}`
      }
    });

    return readStripeResponse<T>(response);
  }
}

async function readStripeResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => null)) as
    | { error?: { message?: string } }
    | null;

  if (!response.ok) {
    throw new Error(payload?.error?.message ?? `Stripe request failed with status ${response.status}`);
  }

  return payload as T;
}

function verifyStripeSignature(rawBody: Buffer, signatureHeader: string, webhookSecret: string): void {
  const parts = Object.fromEntries(
    signatureHeader.split(",").map((part) => {
      const [key, value] = part.split("=", 2);
      return [key, value];
    })
  );

  const timestamp = parts.t;
  const signature = parts.v1;
  if (!timestamp || !signature) {
    throw new Error("Stripe signature header is invalid");
  }

  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds) || Math.abs(Date.now() / 1000 - timestampSeconds) > 300) {
    throw new Error("Stripe webhook timestamp is outside the allowed tolerance");
  }

  const signedPayload = `${timestamp}.${rawBody.toString("utf8")}`;
  const expectedSignature = createHmac("sha256", webhookSecret).update(signedPayload).digest("hex");
  const expected = Buffer.from(expectedSignature, "hex");
  const received = Buffer.from(signature, "hex");

  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    throw new Error("Stripe webhook signature verification failed");
  }
}

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }
  return value;
}
