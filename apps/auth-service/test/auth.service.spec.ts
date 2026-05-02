import { AuthService } from "../src/modules/auth/auth.service";

describe("AuthService", () => {
  it("rejects empty owner user commands", () => {
    const service = new AuthService();

    expect(() =>
      service.createOwnerUser({
        tenantId: "",
        email: "",
        password: "",
        fullName: "",
        idempotencyKey: ""
      })
    ).toThrow("invalid owner user command");
  });
});
