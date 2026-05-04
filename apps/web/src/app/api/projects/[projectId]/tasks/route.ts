import { NextResponse, type NextRequest } from "next/server";
import type { ProjectTask } from "@/features/projects/api/projects.api";
import { createProjectTaskSchema } from "@/features/projects/schemas/project.schemas";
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

  const payload = createProjectTaskSchema.safeParse(await request.json().catch(() => null));

  if (!payload.success) {
    return jsonError(400, "VALIDATION_ERROR", payload.error.issues[0]?.message ?? "Invalid task request.");
  }

  const { projectId } = await context.params;

  try {
    const gatewayResponse = await gatewayFetch(`/projects/${projectId}/tasks`, {
      method: "POST",
      headers: authHeaders(token, {
        "Idempotency-Key": createIdempotencyKey("create-project-task")
      }),
      body: JSON.stringify(payload.data)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<ProjectTask>(gatewayResponse), { status: 201 });
    }

    return gatewayErrorResponse(gatewayResponse, "PROJECT_TASK_CREATE_FAILED", "Could not create project task.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
