import { BillingService } from "../src/modules/billing/billing.service";

describe("BillingService", () => {
  it("rejects invalid trial subscription commands", () => {
    const service = new BillingService();

    expect(() =>
      service.createTrialSubscription({
        tenantId: "",
        planCode: "",
        idempotencyKey: ""
      })
    ).toThrow("invalid trial subscription command");
  });
});
