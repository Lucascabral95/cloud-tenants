import assert from "node:assert/strict";
import test from "node:test";
import { assertStatus, bearer, requestJson, runtimeConfig } from "../../helpers/runtime.mjs";
import { registerTenantAndLogin } from "../../helpers/scenarios.mjs";

test("dashboard summary and projects operations hub work end-to-end", async () => {
  const config = runtimeConfig();
  const setup = await registerTenantAndLogin({
    slugPrefix: "ops-hub",
    ownerFullName: "Operations Owner"
  });
  const token = setup.login.body.access_token;
  const userId = setup.login.body.user.id;

  const dashboardBefore = await requestJson(`${config.gatewayBaseUrl}/dashboard/summary`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(dashboardBefore.response, 200);
  assert.equal(dashboardBefore.body.tenant.id, setup.login.body.tenant.id);
  assert.ok(typeof dashboardBefore.body.project_stats.active === "number");

  const createdLabel = await requestJson(`${config.gatewayBaseUrl}/projects/labels`, {
    method: "POST",
    headers: bearer(token),
    body: JSON.stringify({
      name: "Operations",
      color: "#0EA5E9"
    })
  });
  assertStatus(createdLabel.response, 201);
  assert.ok(createdLabel.body.id);

  const createdProject = await requestJson(`${config.gatewayBaseUrl}/projects`, {
    method: "POST",
    headers: {
      ...bearer(token),
      "Idempotency-Key": `project-${setup.tenantSlug}-ops-001`
    },
    body: JSON.stringify({
      name: "Operations Launch",
      description: "Execute launch checklist",
      priority: "HIGH",
      due_date: "2030-01-15",
      owner_user_id: userId,
      labels: [createdLabel.body.id]
    })
  });
  assertStatus(createdProject.response, 201);
  const projectId = createdProject.body.id;
  assert.ok(projectId);

  const listProjects = await requestJson(
    `${config.gatewayBaseUrl}/projects?search=${encodeURIComponent("Operations Launch")}&status=ACTIVE&page_size=10`,
    {
      method: "GET",
      headers: bearer(token)
    }
  );
  assertStatus(listProjects.response, 200);
  assert.ok(Array.isArray(listProjects.body.items));
  assert.ok(listProjects.body.items.some((project) => project.id === projectId));

  const projectDetail = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(projectDetail.response, 200);
  assert.equal(projectDetail.body.project.id, projectId);
  assert.ok(Array.isArray(projectDetail.body.tasks));
  assert.ok(Array.isArray(projectDetail.body.notes));
  assert.ok(Array.isArray(projectDetail.body.members));
  assert.ok(Array.isArray(projectDetail.body.activity));

  const updatedProject = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}`, {
    method: "PATCH",
    headers: bearer(token),
    body: JSON.stringify({
      status: "BLOCKED",
      health: "AT_RISK",
      priority: "URGENT",
      labels: [createdLabel.body.id]
    })
  });
  assertStatus(updatedProject.response, 200);
  assert.equal(updatedProject.body.status, "BLOCKED");
  assert.equal(updatedProject.body.health, "AT_RISK");

  const createdTask = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}/tasks`, {
    method: "POST",
    headers: bearer(token),
    body: JSON.stringify({
      title: "Prepare tenant onboarding guide",
      assignee_user_id: userId,
      due_date: "2030-01-14"
    })
  });
  assertStatus(createdTask.response, 201);
  assert.ok(createdTask.body.id);

  const updatedTask = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}/tasks/${createdTask.body.id}`, {
    method: "PATCH",
    headers: bearer(token),
    body: JSON.stringify({
      status: "DONE"
    })
  });
  assertStatus(updatedTask.response, 200);
  assert.equal(updatedTask.body.status, "DONE");

  const createdNote = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}/notes`, {
    method: "POST",
    headers: bearer(token),
    body: JSON.stringify({
      body: "Release readiness review completed."
    })
  });
  assertStatus(createdNote.response, 201);
  assert.ok(createdNote.body.id);

  const assignedMember = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}/members`, {
    method: "POST",
    headers: bearer(token),
    body: JSON.stringify({
      user_id: userId,
      role: "OWNER"
    })
  });
  assertStatus(assignedMember.response, 201);
  assert.equal(assignedMember.body.user_id, userId);

  const archivedProject = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}/archive`, {
    method: "POST",
    headers: bearer(token),
    body: JSON.stringify({})
  });
  assertStatus(archivedProject.response, 200);
  assert.equal(archivedProject.body.status, "ARCHIVED");

  const restoredProject = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}/restore`, {
    method: "POST",
    headers: bearer(token),
    body: JSON.stringify({})
  });
  assertStatus(restoredProject.response, 200);
  assert.equal(restoredProject.body.status, "ACTIVE");

  const dashboardAfter = await requestJson(`${config.gatewayBaseUrl}/dashboard/summary`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(dashboardAfter.response, 200);
  assert.ok(Array.isArray(dashboardAfter.body.recent_projects));
  assert.ok(dashboardAfter.body.recent_projects.some((project) => project.id === projectId));
});
