INSERT INTO notification_templates (event_type, channel, version, subject_template, body_template)
VALUES
  ('UserInvited', 'EMAIL', 1, 'You were invited to a workspace', 'You have been invited to join {{tenant_name}} as {{role}}.'),
  ('TenantOnboardingCompleted', 'EMAIL', 1, 'Workspace ready', 'Your workspace {{tenant_name}} is now active.'),
  ('PlanChanged', 'EMAIL', 1, 'Plan updated', 'Your workspace plan changed from {{old_plan}} to {{new_plan}}.'),
  ('InvoiceFailed', 'EMAIL', 1, 'Payment failed', 'The latest invoice for {{tenant_name}} failed to process.'),
  ('UsageLimitExceeded', 'EMAIL', 1, 'Usage limit reached', 'The workspace {{tenant_name}} exceeded the {{limit_type}} limit.')
ON CONFLICT (event_type, channel, version) DO UPDATE
SET
  subject_template = EXCLUDED.subject_template,
  body_template = EXCLUDED.body_template,
  updated_at = now();
