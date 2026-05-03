export type User = {
  id: string;
  email: string;
  full_name?: string;
};

export type Tenant = {
  id: string;
  slug: string;
  name: string;
  status: "ONBOARDING" | "ACTIVE" | "TRIAL" | "SUSPENDED" | "CANCELLED" | "ONBOARDING_FAILED";
};

export type SessionSource = "api" | "demo";

export type Session = {
  user: User;
  tenant: Tenant;
  roles: string[];
  source: SessionSource;
};

export type LoginRequest = {
  email: string;
  password: string;
  tenant_slug: string;
};

export type RegisterCompanyRequest = {
  company_name: string;
  tenant_slug: string;
  owner_email: string;
  owner_password: string;
  owner_full_name: string;
  initial_plan_code: "FREE" | "PRO" | "ENTERPRISE";
};

export type RegisterCompanyResponse = {
  saga_id: string;
  status: "PENDING" | "RUNNING" | "COMPLETED" | "FAILED" | "COMPENSATING" | "COMPENSATED" | "COMPENSATION_FAILED";
  source: SessionSource;
};
