import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { bearer, requestJson, runtimeConfig, assertStatus } from "../../helpers/runtime.mjs";
import { registerTenantAndLogin } from "../../helpers/scenarios.mjs";

const loginResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  user: z.object({
    id: z.string().uuid(),
    email: z.string().email()
  }),
  tenant: z.object({
    id: z.string().uuid(),
    slug: z.string().min(2),
    name: z.string().min(2),
    status: z.string().min(2)
  }),
  roles: z.array(z.string().min(1)).min(1)
});

const meResponseSchema = z.object({
  user: z.object({
    id: z.string().uuid(),
    email: z.string().email()
  }),
  tenant: z.object({
    id: z.string().uuid(),
    slug: z.string().min(2),
    name: z.string().min(2),
    status: z.string().min(2)
  }),
  roles: z.array(z.string().min(1)).min(1)
});

const usageResponseSchema = z.object({
  tenant_id: z.string().uuid(),
  period: z.string().min(7),
  metrics: z.array(
    z.object({
      metric: z.string().min(1),
      current_usage: z.number().int().nonnegative(),
      limit: z.number().int().nonnegative(),
      is_unlimited: z.boolean().optional()
    })
  )
});

const auditResponseSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().uuid(),
      tenant_id: z.string().uuid(),
      action: z.string().min(1),
      ingested_at: z.string().min(10),
      created_at: z.string().min(10)
    })
  ),
  page: z.object({
    page_size: z.number().int().min(1),
    has_more: z.boolean()
  })
});

test("gateway public contracts match runtime payload shapes", async () => {
  const config = runtimeConfig();
  const setup = await registerTenantAndLogin({ slugPrefix: "contract" });
  const accessToken = setup.login.body.access_token;

  const loginValidation = loginResponseSchema.safeParse(setup.login.body);
  assert.equal(loginValidation.success, true);

  const me = await requestJson(`${config.gatewayBaseUrl}/me`, {
    method: "GET",
    headers: bearer(accessToken)
  });
  assertStatus(me.response, 200);
  assert.equal(meResponseSchema.safeParse(me.body).success, true);

  const usage = await requestJson(`${config.gatewayBaseUrl}/usage/current`, {
    method: "GET",
    headers: bearer(accessToken)
  });
  assertStatus(usage.response, 200);
  assert.equal(usageResponseSchema.safeParse(usage.body).success, true);

  const audit = await requestJson(`${config.gatewayBaseUrl}/audit/logs?page_size=10`, {
    method: "GET",
    headers: bearer(accessToken)
  });
  assertStatus(audit.response, 200);
  assert.equal(auditResponseSchema.safeParse(audit.body).success, true);
});
