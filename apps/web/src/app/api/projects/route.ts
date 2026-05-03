import { NextResponse, type NextRequest } from "next/server";
import { createProjectSchema } from "@/features/projects/schemas/project.schemas";
import { createDemoProject, listDemoProjects, type Project } from "@/shared/api/demo-data";
import { createIdempotencyKey } from "@/shared/api/idempotency";
import { gatewayFetch, getToken, isDemoToken, jsonError, readJson, shouldUseDemoFallback } from "../_lib/gateway";

type ProjectsResponse = {
  items: Project[];
};

export async function GET(request: NextRequest) {
  const token = getToken(request);

  if (!token) {
    return jsonError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  if (isDemoToken(token)) {
    return NextResponse.json({ items: listDemoProjects() });
  }

  try {
    const gatewayResponse = await gatewayFetch("/projects", {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<ProjectsResponse>(gatewayResponse));
    }

    if (shouldUseDemoFallback(gatewayResponse.status)) {
      return NextResponse.json({ items: listDemoProjects() });
    }

    return jsonError(gatewayResponse.status, "PROJECTS_FAILED", "Could not load projects.");
  } catch {
    if (shouldUseDemoFallback()) {
      return NextResponse.json({ items: listDemoProjects() });
    }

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

  if (isDemoToken(token)) {
    const result = createDemoProject(payload.data.name);
    if ("error" in result) {
      return NextResponse.json(result.error, { status: 409 });
    }

    return NextResponse.json(result.project, { status: 201 });
  }

  try {
    const gatewayResponse = await gatewayFetch("/projects", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Idempotency-Key": createIdempotencyKey("create-project")
      },
      body: JSON.stringify(payload.data)
    });

    if (gatewayResponse.ok) {
      return NextResponse.json(await readJson<Project>(gatewayResponse), { status: 201 });
    }

    if (shouldUseDemoFallback(gatewayResponse.status)) {
      const result = createDemoProject(payload.data.name);
      if ("error" in result) {
        return NextResponse.json(result.error, { status: 409 });
      }

      return NextResponse.json(result.project, { status: 201 });
    }

    return jsonError(gatewayResponse.status, "PROJECT_CREATE_FAILED", "Could not create project.");
  } catch {
    if (shouldUseDemoFallback()) {
      const result = createDemoProject(payload.data.name);
      if ("error" in result) {
        return NextResponse.json(result.error, { status: 409 });
      }

      return NextResponse.json(result.project, { status: 201 });
    }

    return jsonError(503, "GATEWAY_UNAVAILABLE", "Gateway is unavailable.");
  }
}
