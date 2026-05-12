import { gatewayFetch } from "../../_lib/gateway";

type CheckoutRouteRequest = {
  nextUrl: URL;
};

export function isLocalFrontendRequest(request: CheckoutRouteRequest): boolean {
  const hostname = request.nextUrl.hostname.toLowerCase();
  return hostname === "localhost" || hostname === "127.0.0.1";
}

export async function sendCheckoutRequest(
  request: CheckoutRouteRequest,
  requestInit: RequestInit,
): Promise<Response> {
  if (!isLocalFrontendRequest(request)) {
    return gatewayFetch("/billing/checkout", requestInit);
  }

  try {
    const localResponse = await fetch("http://localhost:8080/api/v1/billing/checkout", {
      ...requestInit,
      cache: "no-store",
    });

    if (localResponse.status !== 404) {
      return localResponse;
    }

    console.warn(
      "[billing.checkout] localhost gateway returned 404, retrying configured gateway",
    );
  } catch (error) {
    console.warn("[billing.checkout] localhost gateway is unavailable, retrying configured gateway", {
      error: error instanceof Error ? error.message : "unknown error",
    });
  }

  return gatewayFetch("/billing/checkout", requestInit);
}
