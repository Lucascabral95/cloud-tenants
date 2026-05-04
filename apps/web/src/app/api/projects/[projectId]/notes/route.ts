import { NextResponse, type NextRequest } from "next/server";
import type { ProjectNote } from "@/features/projects/api/projects.api";
import { createProjectNoteSchema } from "@/features/projects/schemas/project.schemas";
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

  const payload = createProjectNoteSchema.safeParse(await request.json().catch(() => null));

  if (!payload.success) {
    return jsonError(400, "VALIDATION_ERROR", payload.error.issues[0]?.message ?? "Invalid note request.");
  }

  const { projectId } = await context.params;

  try {
    const gatewayResponse = await gatewayFetch(`/projects/${projectId}/notes`, {
      method: "POST",
      headers: authHeaders(token, {
        "Idempotency-Key": createIdempotencyKey("create-project-note")
      }),
      body: JSON.stringify(payload.data)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<ProjectNote>(gatewayResponse), { status: 201 });
    }

    return gatewayErrorResponse(gatewayResponse, "PROJECT_NOTE_CREATE_FAILED", "Could not create project note.");
  } catch {
    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
