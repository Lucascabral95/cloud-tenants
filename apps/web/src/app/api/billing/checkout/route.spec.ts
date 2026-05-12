jest.mock("../../_lib/gateway", () => ({
  gatewayFetch: jest.fn()
}));

import { gatewayFetch } from "../../_lib/gateway";
import { isLocalFrontendRequest, sendCheckoutRequest } from "./checkout-request";

describe("billing checkout route helpers", () => {
  const gatewayFetchMock = gatewayFetch as jest.MockedFunction<typeof gatewayFetch>;
  const originalFetch = global.fetch;
  let consoleWarnSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleWarnSpy = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    gatewayFetchMock.mockReset();
    global.fetch = originalFetch;
    consoleWarnSpy.mockRestore();
  });

  it("detects localhost requests", () => {
    expect(isLocalFrontendRequest(createRequest("http://localhost:3000/billing"))).toBe(true);
    expect(isLocalFrontendRequest(createRequest("http://127.0.0.1:3000/billing"))).toBe(true);
    expect(isLocalFrontendRequest(createRequest("http://example.com/billing"))).toBe(false);
  });

  it("prefers the local gateway for localhost requests", async () => {
    const localResponse = new Response(JSON.stringify({ ok: true }), { status: 200 });
    global.fetch = jest.fn().mockResolvedValue(localResponse) as typeof fetch;

    const response = await sendCheckoutRequest(createRequest("http://localhost:3000/billing"), {
      method: "POST"
    });

    expect(response).toBe(localResponse);
    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:8080/api/v1/billing/checkout",
      expect.objectContaining({
        method: "POST",
        cache: "no-store"
      })
    );
    expect(gatewayFetchMock).not.toHaveBeenCalled();
  });

  it("falls back to the configured gateway after a local 404", async () => {
    const fallbackResponse = new Response(JSON.stringify({ ok: true }), { status: 200 });
    global.fetch = jest.fn().mockResolvedValue(new Response(null, { status: 404 })) as typeof fetch;
    gatewayFetchMock.mockResolvedValue(fallbackResponse);

    const response = await sendCheckoutRequest(createRequest("http://localhost:3000/billing"), {
      method: "POST"
    });

    expect(response).toBe(fallbackResponse);
    expect(gatewayFetchMock).toHaveBeenCalledWith(
      "/billing/checkout",
      expect.objectContaining({
        method: "POST"
      })
    );
  });

  it("uses the configured gateway for non-local requests", async () => {
    const gatewayResponse = new Response(JSON.stringify({ ok: true }), { status: 200 });
    gatewayFetchMock.mockResolvedValue(gatewayResponse);

    const response = await sendCheckoutRequest(createRequest("http://cloudtenants.example.com/billing"), {
      method: "POST"
    });

    expect(response).toBe(gatewayResponse);
    expect(gatewayFetchMock).toHaveBeenCalledWith(
      "/billing/checkout",
      expect.objectContaining({
        method: "POST"
      })
    );
  });
});

function createRequest(url: string) {
  return {
    nextUrl: new URL(url)
  } as never;
}
