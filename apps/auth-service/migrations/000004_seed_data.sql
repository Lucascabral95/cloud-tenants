INSERT INTO roles (code, name, description)
VALUES
  ('OWNER', 'Owner', 'Full control over workspace administration, billing and security.'),
  ('ADMIN', 'Admin', 'Can manage users, projects and tenant settings.'),
  ('MEMBER', 'Member', 'Can work on projects inside the tenant.'),
  ('BILLING_MANAGER', 'Billing manager', 'Can manage plan changes, invoices and payments.'),
  ('READ_ONLY', 'Read only', 'Can view tenant data without mutation rights.')
ON CONFLICT (code) DO UPDATE
SET
  name = EXCLUDED.name,
  description = EXCLUDED.description;

INSERT INTO permissions (code, description)
VALUES
  ('tenant.manage', 'Manage tenant lifecycle and settings.'),
  ('members.manage', 'Invite users and change tenant memberships.'),
  ('projects.manage', 'Create, update and archive projects.'),
  ('billing.manage', 'Manage subscriptions, invoices and upgrades.'),
  ('usage.read', 'Read tenant usage and quota information.'),
  ('audit.read', 'Read audit logs.')
ON CONFLICT (code) DO UPDATE
SET
  description = EXCLUDED.description;

INSERT INTO role_permissions (role_code, permission_code)
VALUES
  ('OWNER', 'tenant.manage'),
  ('OWNER', 'members.manage'),
  ('OWNER', 'projects.manage'),
  ('OWNER', 'billing.manage'),
  ('OWNER', 'usage.read'),
  ('OWNER', 'audit.read'),
  ('ADMIN', 'members.manage'),
  ('ADMIN', 'projects.manage'),
  ('ADMIN', 'usage.read'),
  ('ADMIN', 'audit.read'),
  ('MEMBER', 'projects.manage'),
  ('MEMBER', 'usage.read'),
  ('BILLING_MANAGER', 'billing.manage'),
  ('BILLING_MANAGER', 'usage.read'),
  ('BILLING_MANAGER', 'audit.read'),
  ('READ_ONLY', 'usage.read'),
  ('READ_ONLY', 'audit.read')
ON CONFLICT (role_code, permission_code) DO NOTHING;
