COMPOSE_FILE := deploy/compose/docker-compose.yml
TF_DIR := infra/terraform/envs/dev
export DOCKER_CONFIG := $(CURDIR)/.docker
export BUILDX_NO_DEFAULT_ATTESTATIONS := 1

.PHONY: help doctor install lint build test ci clean clean-deps \
	dev dev-up dev-build-up dev-recreate-web dev-recreate-nest dev-down dev-restart dev-reset dev-ps dev-logs rabbitmq-reset docker-config docker-build docker-build-web docker-build-web-no-cache docker-build-nest docker-build-nest-no-cache docker-build-no-cache infra-up infra-down \
	go-test go-build gateway-run tenant-run usage-run project-run audit-run \
	node-test node-lint node-build web-dev auth-dev billing-dev saga-dev \
	proto-lint proto-generate proto-generate-ts prisma-generate db-migrate \
	tf-fmt tf-init tf-validate deploy-plan deploy-apply

help:
	@echo "CloudTenants commands:"
	@echo "  make doctor            Show required tool versions"
	@echo "  make install           Install npm dependencies and generate Prisma clients"
	@echo "  make lint              Run TypeScript and protobuf lint checks"
	@echo "  make build             Build TypeScript workspaces and Go services"
	@echo "  make test              Run Go and TypeScript tests"
	@echo "  make ci                Run the local CI validation suite"
	@echo "  make clean             Remove generated build/cache artifacts"
	@echo "  make clean-deps        Remove local dependencies and generated artifacts"
	@echo ""
	@echo "Development:"
	@echo "  make dev               Start the full local Docker stack without rebuilding"
	@echo "  make dev-up            Start the full local Docker stack without rebuilding"
	@echo "  make dev-build-up      Build images, then start the full local Docker stack"
	@echo "  make dev-recreate-web  Recreate the Next.js web container"
	@echo "  make dev-recreate-nest Recreate Auth, Billing and Saga containers"
	@echo "  make dev-down          Stop the full local Docker stack"
	@echo "  make dev-restart       Restart the full local Docker stack"
	@echo "  make dev-reset         Stop stack and remove compose volumes"
	@echo "  make dev-ps            Show local stack status"
	@echo "  make dev-logs          Follow local stack logs"
	@echo "  make rabbitmq-reset    Remove only RabbitMQ container and local volume"
	@echo "  make docker-config     Validate Docker Compose config"
	@echo "  make docker-build      Build all Docker images"
	@echo "  make docker-build-web  Build only the Next.js web image"
	@echo "  make docker-build-web-no-cache Build only the Next.js web image without cache"
	@echo "  make docker-build-nest Build Auth, Billing and Saga images"
	@echo "  make docker-build-nest-no-cache Build Auth, Billing and Saga images without cache"
	@echo "  make docker-build-no-cache Build all Docker images without cache"
	@echo "  make infra-up          Start only infrastructure services"
	@echo "  make infra-down        Stop only infrastructure services"
	@echo ""
	@echo "Services:"
	@echo "  make web-dev           Start Next.js web app"
	@echo "  make auth-dev          Start Auth service"
	@echo "  make billing-dev       Start Billing service"
	@echo "  make saga-dev          Start Saga Orchestrator"
	@echo "  make gateway-run       Run Go Gateway"
	@echo "  make tenant-run        Run Go Tenant service"
	@echo "  make usage-run         Run Go Usage service"
	@echo "  make project-run       Run Go Project service"
	@echo "  make audit-run         Run Go Audit service"
	@echo ""
	@echo "Contracts and database:"
	@echo "  make proto-lint        Lint protobuf contracts with Buf"
	@echo "  make proto-generate    Generate Go protobuf clients"
	@echo "  make proto-generate-ts Generate TypeScript protobuf clients"
	@echo "  make prisma-generate   Generate Prisma clients"
	@echo "  make db-migrate        Run database migrations placeholder"
	@echo ""
	@echo "Deployment:"
	@echo "  make tf-fmt            Format Terraform files"
	@echo "  make tf-init           Initialize Terraform dev environment"
	@echo "  make tf-validate       Validate Terraform dev environment"
	@echo "  make deploy-plan       Create Terraform deployment plan"
	@echo "  make deploy-apply      Apply Terraform deployment plan"

doctor:
	@echo "Docker:"
	@docker --version
	@echo "Docker Compose:"
	@docker compose version
	@echo "Go:"
	@go version
	@echo "Node:"
	@node --version
	@echo "npm:"
	@npm --version

install:
	npm install
	npm run prisma:generate

lint: node-lint proto-lint

build: node-build go-build

ci: lint test docker-config

dev: dev-up

dev-up:
	docker compose -f $(COMPOSE_FILE) up -d

dev-build-up:
	docker compose -f $(COMPOSE_FILE) up --build -d

dev-recreate-web:
	docker compose -f $(COMPOSE_FILE) up -d --force-recreate web

dev-recreate-nest:
	docker compose -f $(COMPOSE_FILE) up -d --force-recreate auth-service billing-service saga-orchestrator

dev-down:
	docker compose -f $(COMPOSE_FILE) down

dev-restart: dev-down dev-up

dev-reset:
	docker compose -f $(COMPOSE_FILE) down -v --remove-orphans

dev-ps:
	docker compose -f $(COMPOSE_FILE) ps

dev-logs:
	docker compose -f $(COMPOSE_FILE) logs -f

rabbitmq-reset:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/dev/reset-rabbitmq.ps1

docker-config:
	docker compose -f $(COMPOSE_FILE) config --quiet

docker-build:
	docker compose -f $(COMPOSE_FILE) build

docker-build-web:
	docker compose -f $(COMPOSE_FILE) build web

docker-build-web-no-cache:
	docker compose -f $(COMPOSE_FILE) build --no-cache web

docker-build-nest:
	docker compose -f $(COMPOSE_FILE) build auth-service billing-service saga-orchestrator

docker-build-nest-no-cache:
	docker compose -f $(COMPOSE_FILE) build --no-cache auth-service billing-service saga-orchestrator

docker-build-no-cache:
	docker compose -f $(COMPOSE_FILE) build --no-cache

infra-up:
	docker compose -f $(COMPOSE_FILE) up -d postgres redis rabbitmq prometheus grafana loki tempo

infra-down:
	docker compose -f $(COMPOSE_FILE) stop postgres redis rabbitmq prometheus grafana loki tempo

go-test:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/ci/test-go.ps1

go-build:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/ci/build-go.ps1

gateway-run:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/dev/run-go.ps1 -Service gateway

tenant-run:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/dev/run-go.ps1 -Service tenant

usage-run:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/dev/run-go.ps1 -Service usage

project-run:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/dev/run-go.ps1 -Service project

audit-run:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/dev/run-go.ps1 -Service audit

node-test:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/ci/test-node.ps1

node-lint:
	npm run lint --workspaces --if-present

node-build:
	npm run build --workspaces --if-present

web-dev:
	npm run dev --workspace=@cloudtenants/web

auth-dev:
	npm run start:dev --workspace=@cloudtenants/auth-service

billing-dev:
	npm run start:dev --workspace=@cloudtenants/billing-service

saga-dev:
	npm run start:dev --workspace=@cloudtenants/saga-orchestrator

proto-lint:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/proto/lint.ps1

proto-generate:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/proto/generate.ps1

proto-generate-ts:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/proto/generate-ts.ps1

prisma-generate:
	npm run prisma:generate

db-migrate:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/db/migrate.ps1

tf-fmt:
	terraform -chdir=infra/terraform fmt -recursive

tf-init:
	terraform -chdir=$(TF_DIR) init

tf-validate:
	terraform -chdir=$(TF_DIR) validate

deploy-plan: tf-init tf-validate
	terraform -chdir=$(TF_DIR) plan

deploy-apply: tf-init tf-validate
	terraform -chdir=$(TF_DIR) apply

clean:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/dev/clean.ps1

clean-deps:
	powershell -NoProfile -ExecutionPolicy Bypass -File scripts/dev/clean.ps1 -IncludeDependencies

test: go-test node-test
