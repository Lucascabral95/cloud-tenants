import { NextResponse, type NextRequest } from "next/server";
import { updateProjectSchema } from "@/features/projects/schemas/project.schemas";
import type { ProjectDetail, Project } from "@/features/projects/api/projects.api";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../_lib/gateway";

type RouteContext = {
  params: Promise<{
    projectId: string;
  }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  const { projectId } = await context.params;

  try {
    const gatewayResponse = await gatewayFetch(`/projects/${projectId}`, {
      headers: authHeaders(token)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<ProjectDetail>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "PROJECT_DETAIL_FAILED", "Could not load project detail.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  const payload = updateProjectSchema.safeParse(await request.json().catch(() => null));

  if (!payload.success) {
    return jsonError(400, "VALIDATION_ERROR", payload.error.issues[0]?.message ?? "Invalid project request.");
  }

  const { projectId } = await context.params;

  try {
    const gatewayResponse = await gatewayFetch(`/projects/${projectId}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(payload.data)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<Project>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "PROJECT_UPDATE_FAILED", "Could not update project.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
