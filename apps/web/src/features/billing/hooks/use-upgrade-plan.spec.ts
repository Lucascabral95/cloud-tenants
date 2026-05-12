import { isStripeCheckoutUrl } from "./use-upgrade-plan";

describe("isStripeCheckoutUrl", () => {
  it("accepts hosted Stripe checkout URLs", () => {
    expect(isStripeCheckoutUrl("https://checkout.stripe.com/c/pay/cs_test_123")).toBe(true);
  });

  it("rejects non-https URLs", () => {
    expect(isStripeCheckoutUrl("http://checkout.stripe.com/c/pay/cs_test_123")).toBe(false);
  });

  it("rejects non-Stripe hosts", () => {
    expect(isStripeCheckoutUrl("https://example.com/checkout")).toBe(false);
  });

  it("rejects malformed values", () => {
    expect(isStripeCheckoutUrl("not-a-url")).toBe(false);
  });
});
