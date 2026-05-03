import { NextResponse } from "next/server";
import type { OnboardingStatusResponse } from "@/features/auth/types";
import type { GatewayError } from "../../../../_lib/gateway";
import { gatewayFetch, jsonError, readJson } from "../../../../_lib/gateway";

type RouteContext = {
  params: Promise<{
    sagaId: string;
  }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { sagaId } = await context.params;
  const gatewayResponse = await gatewayFetch(`/auth/onboarding-status/${sagaId}`, {
    method: "GET"
  });

  if (gatewayResponse.ok) {
    return NextResponse.json(await readJson<OnboardingStatusResponse>(gatewayResponse));
  }

  const gatewayError = await readJson<GatewayError>(gatewayResponse).catch(() => null);
  return jsonError(
    gatewayResponse.status,
    gatewayError?.code ?? "ONBOARDING_STATUS_FAILED",
    gatewayError?.message ?? "Onboarding status could not be loaded."
  );
}
