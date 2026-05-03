export type UserRow = {
  id: string;
  email: string;
  full_name: string | null;
  status: string;
  created_at: Date;
  updated_at: Date;
};

export type TenantMembershipRow = {
  id: string;
  user_id: string;
  tenant_id: string;
  role: string;
  status: string;
  created_at: Date;
  updated_at: Date;
};

export type RefreshSessionRow = {
  id: string;
  user_id: string;
  tenant_id: string;
  token_hash: string;
  status: string;
  expires_at: Date;
  created_at: Date;
};

export type InvitationRow = {
  id: string;
  tenant_id: string;
  email: string;
  role: string;
  status: string;
  expires_at: Date;
  created_at: Date;
};

export type IdempotencyKeyRow = {
  operation: string;
  key: string;
  request_hash: string;
  response_payload: unknown;
  status: string;
  expires_at: Date;
  created_at: Date;
  updated_at: Date;
};

export type AuthUser = {
  id: string;
  email: string;
  fullName: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

export type AuthTenantMembership = {
  id: string;
  userId: string;
  tenantId: string;
  role: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

export type AuthRefreshSession = {
  id: string;
  userId: string;
  tenantId: string;
  tokenHash: string;
  status: string;
  expiresAt: Date;
  createdAt: Date;
};

export type AuthInvitation = {
  id: string;
  tenantId: string;
  email: string;
  role: string;
  status: string;
  expiresAt: Date;
  createdAt: Date;
};

export type AuthIdempotencyRecord = {
  operation: string;
  key: string;
  requestHash: string;
  responsePayload: unknown;
  status: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

export function mapUserRow(row: UserRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapTenantMembershipRow(row: TenantMembershipRow): AuthTenantMembership {
  return {
    id: row.id,
    userId: row.user_id,
    tenantId: row.tenant_id,
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function mapRefreshSessionRow(row: RefreshSessionRow): AuthRefreshSession {
  return {
    id: row.id,
    userId: row.user_id,
    tenantId: row.tenant_id,
    tokenHash: row.token_hash,
    status: row.status,
    expiresAt: row.expires_at,
    createdAt: row.created_at
  };
}

export function mapInvitationRow(row: InvitationRow): AuthInvitation {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    email: row.email,
    role: row.role,
    status: row.status,
    expiresAt: row.expires_at,
    createdAt: row.created_at
  };
}

export function mapIdempotencyKeyRow(row: IdempotencyKeyRow): AuthIdempotencyRecord {
  return {
    operation: row.operation,
    key: row.key,
    requestHash: row.request_hash,
    responsePayload: row.response_payload,
    status: row.status,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
