import { NextResponse, type NextRequest } from "next/server";
import type { ProjectLabelsResponse } from "@/features/projects/api/projects.api";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../_lib/gateway";

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  try {
    const gatewayResponse = await gatewayFetch("/projects/labels", {
      headers: authHeaders(token)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<ProjectLabelsResponse>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "PROJECT_LABELS_FAILED", "Could not load project labels.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}

export async function POST(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  try {
    const gatewayResponse = await gatewayFetch("/projects/labels", {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(await request.json().catch(() => ({})))
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson(gatewayResponse), { status: 201 });
    }

    return gatewayErrorResponse(gatewayResponse, "PROJECT_LABEL_CREATE_FAILED", "Could not create project label.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
