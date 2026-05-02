# Event Contracts

CloudTenants events use a stable envelope:

- `event_id`
- `event_type`
- `schema_version`
- `tenant_id`
- `correlation_id`
- `occurred_at`
- `producer`
- `payload`

Consumers must deduplicate by `event_id` and treat unknown payload fields as forward-compatible additions.
