import { NextResponse, type NextRequest } from "next/server";
import type { ProjectTask } from "@/features/projects/api/projects.api";
import { updateProjectTaskSchema } from "@/features/projects/schemas/project.schemas";
import { authHeaders, gatewayErrorResponse, gatewayFetch, getToken, jsonError, readJson } from "../../../../_lib/gateway";

type RouteContext = {
  params: Promise<{
    projectId: string;
    taskId: string;
  }>;
};

export async function PATCH(request: NextRequest, context: RouteContext) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  const payload = updateProjectTaskSchema.safeParse(await request.json().catch(() => null));

  if (!payload.success) {
    return jsonError(400, "VALIDATION_ERROR", payload.error.issues[0]?.message ?? "Invalid task request.");
  }

  const { projectId, taskId } = await context.params;

  try {
    const gatewayResponse = await gatewayFetch(`/projects/${projectId}/tasks/${taskId}`, {
      method: "PATCH",
      headers: authHeaders(token),
      body: JSON.stringify(payload.data)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<ProjectTask>(gatewayResponse));
    }

    return gatewayErrorResponse(gatewayResponse, "PROJECT_TASK_UPDATE_FAILED", "Could not update project task.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
