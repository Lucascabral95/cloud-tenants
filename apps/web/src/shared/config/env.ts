export const env = {
  gatewayUrl: process.env.NEXT_PUBLIC_GATEWAY_URL ?? "http://localhost:8080/api/v1",
  demoFallbackEnabled: process.env.NEXT_PUBLIC_DEMO_FALLBACK !== "false"
};
