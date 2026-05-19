export type TenantOnboardingBusinessErrorCode =
  | "TENANT_SLUG_ALREADY_EXISTS"
  | "OWNER_CREDENTIALS_MISMATCH";

export class TenantOnboardingBusinessError extends Error {
  constructor(
    readonly code: TenantOnboardingBusinessErrorCode,
    message: string
  ) {
    super(message);
    this.name = "TenantOnboardingBusinessError";
  }
}

export class TenantSlugAlreadyExistsError extends TenantOnboardingBusinessError {
  constructor(tenantSlug: string) {
    super("TENANT_SLUG_ALREADY_EXISTS", `Tenant slug '${tenantSlug}' is already registered or being onboarded.`);
    this.name = "TenantSlugAlreadyExistsError";
  }
}

export class OwnerCredentialsMismatchError extends TenantOnboardingBusinessError {
  constructor(ownerEmail: string) {
    super(
      "OWNER_CREDENTIALS_MISMATCH",
      `Owner '${ownerEmail}' is already registered with different credentials.`
    );
    this.name = "OwnerCredentialsMismatchError";
  }
}
