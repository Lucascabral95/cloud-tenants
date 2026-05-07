## Summary

Describe the change and the user or system behavior it affects.

## Type

- [ ] Feature
- [ ] Fix
- [ ] Tests
- [ ] Documentation
- [ ] Refactor
- [ ] CI/CD

## Validation

- [ ] `npm run lint --workspaces --if-present`
- [ ] `npm run test --workspaces --if-present`
- [ ] `npm run build --workspaces --if-present`
- [ ] `make go-test`
- [ ] `make contracts-test`
- [ ] `make integration-test`
- [ ] `make e2e-test`

## Backend Checklist

- [ ] Tenant isolation is enforced in backend code.
- [ ] SQL uses parameters, not user-input concatenation.
- [ ] Critical writes use idempotency keys where required.
- [ ] Migrations are service-owned and were run twice locally.
- [ ] OpenAPI, protobuf, or event contracts were updated when needed.

## Frontend Checklist

- [ ] Loading, empty, error, and unauthorized states are handled.
- [ ] Forms validate with Zod/react-hook-form where applicable.
- [ ] Protected-route behavior remains correct.
- [ ] Screenshots or browser notes are included for visible UI changes.

## Security Notes

Describe any auth, tenant access, secret, dependency, or data exposure impact.
