import { NextResponse, type NextRequest } from "next/server";
import type { ProjectMember } from "@/features/projects/api/projects.api";
import { addProjectMemberSchema } from "@/features/projects/schemas/project.schemas";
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

  const payload = addProjectMemberSchema.safeParse(await request.json().catch(() => null));

  if (!payload.success) {
    return jsonError(400, "VALIDATION_ERROR", payload.error.issues[0]?.message ?? "Invalid member request.");
  }

  const { projectId } = await context.params;

  try {
    const gatewayResponse = await gatewayFetch(`/projects/${projectId}/members`, {
      method: "POST",
      headers: authHeaders(token, {
        "Idempotency-Key": createIdempotencyKey("add-project-member")
      }),
      body: JSON.stringify(payload.data)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<ProjectMember>(gatewayResponse), { status: 201 });
    }

    return gatewayErrorResponse(gatewayResponse, "PROJECT_MEMBER_ADD_FAILED", "Could not add project member.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
