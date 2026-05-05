import { ApiRequestError, apiFetch } from "./client";

describe("apiFetch", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.NEXT_PUBLIC_GATEWAY_URL;
    Reflect.deleteProperty(globalThis, "window");
  });

  it("refreshes the session once and retries internal API requests after a 401", async () => {
    Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: "UNAUTHORIZED",
            message: "Access token expired.",
            correlation_id: "corr-401"
          }),
          {
            status: 401,
            headers: {
              "Content-Type": "application/json"
            }
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(null, {
          status: 204
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: {
            "Content-Type": "application/json"
          }
        })
      ) as jest.MockedFunction<typeof fetch>;
    globalThis.fetch = fetchMock;

    const result = await apiFetch<{ items: unknown[] }>("/api/projects");

    expect(result).toEqual({ items: [] });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/projects");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("/api/auth/refresh");
    expect(fetchMock.mock.calls[2]?.[0]).toBe("/api/projects");
  });

  it("does not try to refresh auth endpoints after a 401", async () => {
    Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
    const fetchMock = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: "UNAUTHORIZED",
          message: "Refresh token is invalid.",
          correlation_id: "corr-auth"
        }),
        {
          status: 401,
          headers: {
            "Content-Type": "application/json"
          }
        }
      )
    ) as jest.MockedFunction<typeof fetch>;
    globalThis.fetch = fetchMock;

    await expect(apiFetch("/api/auth/session")).rejects.toBeInstanceOf(ApiRequestError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/auth/session");
  });

  it("uses the configured gateway base URL for public API paths", async () => {
    process.env.NEXT_PUBLIC_GATEWAY_URL = "https://gateway.example.test/api/v1";
    const fetchMock = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          "Content-Type": "application/json"
        }
      })
    ) as jest.MockedFunction<typeof fetch>;
    globalThis.fetch = fetchMock;

    const result = await apiFetch<{ ok: boolean }>("/projects");

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://gateway.example.test/api/v1/projects",
      expect.objectContaining({
        credentials: "include",
        headers: expect.objectContaining({
          "Content-Type": "application/json"
        })
      })
    );
  });
});
