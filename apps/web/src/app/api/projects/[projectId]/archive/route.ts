import { NextResponse, type NextRequest } from "next/server";
import type { Project } from "@/features/projects/api/projects.api";
import { createIdempotencyKey } from "@/shared/api/idempotency";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../../_lib/gateway";

type RouteContext = {
  params: Promise<{
    projectId: string;
  }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  const { projectId } = await context.params;

  try {
    const gatewayResponse = await gatewayFetch(`/projects/${projectId}/archive`, {
      method: "POST",
      headers: authHeaders(token, {
        "Idempotency-Key": createIdempotencyKey("archive-project")
      })
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<Project>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "PROJECT_ARCHIVE_FAILED", "Could not archive project.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
