COMPOSE_FILE := deploy/compose/docker-compose.yml

.PHONY: help dev-up dev-down go-test node-test proto-lint proto-generate proto-generate-ts prisma-generate test

help:
	@echo "CloudTenants commands:"
	@echo "  make dev-up           Start local infrastructure"
	@echo "  make dev-down         Stop local infrastructure"
	@echo "  make go-test          Run Go service tests"
	@echo "  make node-test        Run TypeScript workspace tests"
	@echo "  make proto-lint       Lint protobuf contracts with Buf"
	@echo "  make proto-generate   Generate Go protobuf clients"
	@echo "  make proto-generate-ts Generate TypeScript protobuf clients"
	@echo "  make prisma-generate  Generate Prisma clients"
	@echo "  make test             Run local validation suite"

dev-up:
	docker compose -f $(COMPOSE_FILE) up -d

dev-down:
	docker compose -f $(COMPOSE_FILE) down

go-test:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/ci/test-go.ps1

node-test:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/ci/test-node.ps1

proto-lint:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/proto/lint.ps1

proto-generate:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/proto/generate.ps1

proto-generate-ts:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/proto/generate-ts.ps1

prisma-generate:
	npm run prisma:generate

test: go-test node-test
