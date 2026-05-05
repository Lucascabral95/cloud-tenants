import assert from "node:assert/strict";
import test from "node:test";
import { bearer, requestJson, runtimeConfig, assertStatus } from "../../helpers/runtime.mjs";
import { registerTenantAndLogin } from "../../helpers/scenarios.mjs";

test("audit logs support cursor pagination and validate invalid query input", async () => {
  const config = runtimeConfig();
  const setup = await registerTenantAndLogin({ slugPrefix: "audit" });
  const token = setup.login.body.access_token;

  const createProject = await requestJson(`${config.gatewayBaseUrl}/projects`, {
    method: "POST",
    headers: {
      ...bearer(token),
      "Idempotency-Key": `project-${setup.tenantSlug}-001`
    },
    body: JSON.stringify({
      name: "Audit baseline project",
      description: "Creates audit stream"
    })
  });
  assertStatus(createProject.response, 201);
  const projectId = createProject.body.id;

  const updateProject = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}`, {
    method: "PATCH",
    headers: bearer(token),
    body: JSON.stringify({
      name: "Audit baseline project updated",
      priority: "HIGH"
    })
  });
  assertStatus(updateProject.response, 200);

  const createNote = await requestJson(`${config.gatewayBaseUrl}/projects/${projectId}/notes`, {
    method: "POST",
    headers: {
      ...bearer(token),
      "Idempotency-Key": `note-${setup.tenantSlug}-001`
    },
    body: JSON.stringify({
      body: "Timeline note for audit pagination test"
    })
  });
  assertStatus(createNote.response, 201);

  const firstPage = await requestJson(`${config.gatewayBaseUrl}/audit/logs?page_size=2`, {
    method: "GET",
    headers: bearer(token)
  });
  assertStatus(firstPage.response, 200);
  assert.equal(firstPage.body.page.page_size, 2);
  assert.ok(Array.isArray(firstPage.body.items));
  assert.ok(firstPage.body.items.length >= 1);

  if (firstPage.body.page.has_more) {
    assert.ok(firstPage.body.page.next_cursor);
    const secondPage = await requestJson(
      `${config.gatewayBaseUrl}/audit/logs?page_size=2&cursor=${encodeURIComponent(firstPage.body.page.next_cursor)}`,
      {
        method: "GET",
        headers: bearer(token)
      }
    );
    assertStatus(secondPage.response, 200);
    if (secondPage.body.items.length > 0) {
      assert.notEqual(secondPage.body.items[0].id, firstPage.body.items[0].id);
    }
  }

  const invalidPageSize = await requestJson(`${config.gatewayBaseUrl}/audit/logs?page_size=0`, {
    method: "GET",
    headers: bearer(token)
  });
  assert.equal(invalidPageSize.response.status, 400);
  assert.equal(invalidPageSize.body.code, "VALIDATION_ERROR");

  const invalidDateRange = await requestJson(
    `${config.gatewayBaseUrl}/audit/logs?from=2026-05-05T00:00:00Z&to=2026-05-04T00:00:00Z`,
    {
      method: "GET",
      headers: bearer(token)
    }
  );
  assert.equal(invalidDateRange.response.status, 400);
  assert.equal(invalidDateRange.body.code, "INVALID_DATE_RANGE");

  const invalidCursor = await requestJson(`${config.gatewayBaseUrl}/audit/logs?cursor=not-a-valid-cursor`, {
    method: "GET",
    headers: bearer(token)
  });
  assert.equal(invalidCursor.response.status, 400);
  assert.equal(invalidCursor.body.code, "INVALID_CURSOR");
});
