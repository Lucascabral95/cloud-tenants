const defaultGatewayUrl = "http://localhost:8080/api/v1";

export const env = {
  gatewayUrl: normalizeGatewayUrl(
    process.env.GATEWAY_INTERNAL_URL ?? process.env.NEXT_PUBLIC_GATEWAY_URL ?? defaultGatewayUrl
  ),
  demoFallbackEnabled: process.env.NEXT_PUBLIC_DEMO_FALLBACK === "true"
};

function normalizeGatewayUrl(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, "");
  if (trimmed === "") {
    return defaultGatewayUrl;
  }

  // Accept both styles:
  // - http://host:port
  // - http://host:port/api/v1
  if (/\/api\/v1$/i.test(trimmed)) {
    return trimmed;
  }

  return `${trimmed}/api/v1`;
}
