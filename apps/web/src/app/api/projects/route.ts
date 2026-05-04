import { NextResponse, type NextRequest } from "next/server";
import { createProjectSchema } from "@/features/projects/schemas/project.schemas";
import { createIdempotencyKey } from "@/shared/api/idempotency";
import type { Project, ProjectsResponse } from "@/features/projects/api/projects.api";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../_lib/gateway";

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  try {
    const gatewayResponse = await gatewayFetch(`/projects${request.nextUrl.search}`, {
      headers: authHeaders(token)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<ProjectsResponse>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "PROJECTS_FAILED", "Could not load projects.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}

export async function POST(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  const payload = createProjectSchema.safeParse(await request.json().catch(() => null));

  if (!payload.success) {
    return jsonError(400, "VALIDATION_ERROR", payload.error.issues[0]?.message ?? "Invalid project request.");
  }

  try {
    const gatewayResponse = await gatewayFetch("/projects", {
      method: "POST",
      headers: authHeaders(token, {
        "Idempotency-Key": createIdempotencyKey("create-project")
      }),
      body: JSON.stringify(payload.data)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<Project>(gatewayResponse), { status: 201 });
    }

    return gatewayErrorResponse(gatewayResponse, "PROJECT_CREATE_FAILED", "Could not create project.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
