COMPOSE_FILE := deploy/compose/docker-compose.yml
COMPOSE_ENV_FILE := $(if $(wildcard .env),--env-file .env,)
COMPOSE := docker compose $(COMPOSE_ENV_FILE) -f $(COMPOSE_FILE)
TF_DIR := infra/terraform/envs/dev
TF_BOOTSTRAP_DIR := infra/terraform/bootstrap
ifeq ($(OS),Windows_NT)
POWERSHELL := powershell
else
POWERSHELL := pwsh
endif
export DOCKER_CONFIG := $(CURDIR)/.docker
export BUILDX_NO_DEFAULT_ATTESTATIONS := 1
API_SERVICES := gateway project-service usage-service audit-service
NEST_SERVICES := auth-service billing-service saga-orchestrator
INFRA_SERVICES := postgres redis rabbitmq prometheus grafana loki tempo

.PHONY: help doctor seed-dev demo-ready install lint build test ci clean clean-deps \
	dev dev-up dev-build-up dev-recreate-web dev-recreate-api dev-recreate-nest dev-refresh-api dev-down dev-restart dev-reset dev-ps dev-logs rabbitmq-reset docker-config docker-build docker-build-web docker-build-web-no-cache docker-build-api docker-build-api-no-cache docker-build-nest docker-build-nest-no-cache docker-build-no-cache infra-up infra-down \
	go-test go-race go-build contracts-test integration-test e2e-test smoke-test test-integration test-e2e test-smoke gateway-run tenant-run usage-run project-run audit-run \
	node-test node-lint node-build web-dev auth-dev billing-dev saga-dev \
	proto-lint proto-generate proto-generate-ts gateway-swagger gateway-swagger-check db-migrate db-migrate-auth db-migrate-tenant db-migrate-billing db-migrate-usage db-migrate-project db-migrate-audit db-migrate-saga db-migrate-notification \
	tf-fmt tf-bootstrap-init tf-bootstrap-plan tf-bootstrap-apply tf-init tf-validate deploy-plan deploy-apply deploy-destroy deploy-push-images deploy-migrate deploy-smoke docker-build-db-migrator \
	aws-first-time-setup aws-plan aws-apply aws-apply-ecr aws-create-from-zero aws-deploy aws-destroy aws-detach-ecr-state aws-force-unlock aws-sync-dev-foundation aws-sync-stripe-vars aws-setup-files aws-bootstrap-init aws-bootstrap-plan aws-bootstrap-apply aws-import-github-oidc aws-print-github-role aws-infra-init aws-infra-validate aws-deploy-plan aws-deploy-apply aws-push-images aws-run-migrations aws-redeploy-services aws-smoke-test aws-print-urls

help:
	@echo "CloudTenants commands:"
	@echo "  make doctor            Diagnose local tools, Docker, ports, health and migrations"
	@echo "  make seed-dev          Create or reuse realistic local demo data"
	@echo "  make demo-ready        Start stack, migrate DBs, diagnose runtime, and seed demo data"
	@echo "  make install           Install npm dependencies"
	@echo "  make lint              Run TypeScript and protobuf lint checks"
	@echo "  make build             Build TypeScript workspaces and Go services"
	@echo "  make test              Run Go, TypeScript and contract tests"
	@echo "  make test-integration  Run integration tests with real services and DB"
	@echo "  make test-e2e          Run API E2E tests against gateway"
	@echo "  make test-smoke        Run k6 smoke checks"
	@echo "  make go-race           Run Go tests with race detector"
	@echo "  make ci                Run the local CI validation suite"
	@echo "  make clean             Remove generated build/cache artifacts"
	@echo "  make clean-deps        Remove local dependencies and generated artifacts"
	@echo ""
	@echo "Development:"
	@echo "  make dev               Start the full local Docker stack without rebuilding"
	@echo "  make dev-up            Start the full local Docker stack without rebuilding"
	@echo "  make dev-build-up      Build images, then start the full local Docker stack"
	@echo "  make dev-recreate-web  Recreate the Next.js web container"
	@echo "  make dev-recreate-api  Recreate Gateway, Project, Usage and Audit containers"
	@echo "  make dev-recreate-nest Recreate Auth, Billing and Saga containers"
	@echo "  make dev-refresh-api   Rebuild and recreate Gateway, Project, Usage and Audit"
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
	@echo "  make docker-build-api  Build only Gateway, Project, Usage and Audit images"
	@echo "  make docker-build-api-no-cache Build only Gateway, Project, Usage and Audit images without cache"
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
	@echo "  make gateway-swagger   Generate Swagger docs for the Go API Gateway"
	@echo "  make db-migrate        Run database migrations for all services"
	@echo "  make db-migrate-auth   Run Auth service migrations"
	@echo "  make db-migrate-tenant Run Tenant service migrations"
	@echo "  make db-migrate-billing Run Billing service migrations"
	@echo "  make db-migrate-usage  Run Usage service migrations"
	@echo "  make db-migrate-project Run Project service migrations"
	@echo "  make db-migrate-audit  Run Audit service migrations"
	@echo "  make db-migrate-saga   Run Saga Orchestrator migrations"
	@echo "  make db-migrate-notification Run Notification service migrations"
	@echo ""
	@echo "Deployment:"
	@echo "  make aws-first-time-setup Prepare Terraform files, initialize bootstrap and create AWS deploy role"
	@echo "  make aws-plan          Run terraform plan for AWS dev"
	@echo "  make aws-apply         Run terraform apply for AWS dev"
	@echo "  make aws-deploy        Build/push images, apply Terraform, run migrations, smoke test and print URLs"
	@echo "  make aws-create-from-zero Destroy AWS dev and recreate the full stack from scratch"
	@echo "  make aws-destroy       Destroy AWS dev, keeping ECR repositories and images"
	@echo "  make aws-force-unlock LOCK_ID=<id> Remove a stale Terraform lock for AWS dev"
	@echo "  make aws-sync-dev-foundation Restore/import existing dev secrets and security groups before apply"
	@echo "  make aws-sync-stripe-vars Copy Stripe values from .env into dev Terraform tfvars"
	@echo "  make aws-setup-files   Create local Terraform tfvars files from project defaults"
	@echo "  make aws-bootstrap-init Initialize AWS Terraform bootstrap"
	@echo "  make aws-bootstrap-plan Preview AWS remote-state and GitHub OIDC bootstrap"
	@echo "  make aws-bootstrap-apply Create AWS remote-state and GitHub OIDC deploy role"
	@echo "  make aws-import-github-oidc Import an existing GitHub OIDC provider into Terraform state"
	@echo "  make aws-print-github-role Print GitHub Actions AWS deploy role ARN"
	@echo "  make aws-push-images   Build and push local images to AWS ECR"
	@echo "  make aws-run-migrations Run database migrations in AWS ECS"
	@echo "  make aws-redeploy-services Force a new ECS deployment for AWS dev services"
	@echo "  make aws-smoke-test    Check deployed AWS web and gateway health"
	@echo "  make aws-print-urls    Print deployed web and gateway URLs"
	@echo "  make tf-fmt            Format Terraform files"
	@echo "  make tf-bootstrap-init Initialize Terraform remote-state bootstrap"
	@echo "  make tf-bootstrap-plan Plan Terraform remote-state bootstrap"
	@echo "  make tf-bootstrap-apply Apply Terraform remote-state bootstrap"
	@echo "  make tf-init           Initialize Terraform dev environment"
	@echo "  make tf-validate       Validate Terraform dev environment"
	@echo "  make deploy-plan       Create Terraform deployment plan"
	@echo "  make deploy-apply      Apply Terraform deployment plan"
	@echo "  make deploy-destroy    Destroy Terraform deployment resources"
	@echo "  make deploy-push-images Build and push local images to AWS ECR"
	@echo "  make deploy-migrate    Run AWS ECS database migrator task"
	@echo "  make deploy-smoke      Run smoke checks against AWS Terraform outputs"
	@echo "  make docker-build-db-migrator Build the database migrator image"

doctor:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/dev/doctor.ps1

seed-dev:
	node scripts/dev/seed-dev.mjs

demo-ready: dev-up db-migrate doctor seed-dev

install:
	npm install

lint: node-lint proto-lint

build: node-build go-build

ci: lint test docker-config build

dev: dev-up

dev-up:
	$(COMPOSE) up -d

dev-build-up:
	$(COMPOSE) up --build -d

dev-recreate-web:
	$(COMPOSE) up -d --force-recreate web

dev-recreate-api:
	$(COMPOSE) up -d --force-recreate $(API_SERVICES)

dev-recreate-nest:
	$(COMPOSE) up -d --force-recreate $(NEST_SERVICES)

dev-refresh-api: docker-build-api dev-recreate-api

dev-down:
	$(COMPOSE) down

dev-restart: dev-down dev-up

dev-reset:
	$(COMPOSE) down -v --remove-orphans

dev-ps:
	$(COMPOSE) ps

dev-logs:
	$(COMPOSE) logs -f

rabbitmq-reset:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/dev/reset-rabbitmq.ps1

docker-config:
	$(COMPOSE) config --quiet

docker-build:
	$(COMPOSE) build

docker-build-web:
	$(COMPOSE) build web

docker-build-web-no-cache:
	$(COMPOSE) build --no-cache web

docker-build-api:
	$(COMPOSE) build $(API_SERVICES)

docker-build-api-no-cache:
	$(COMPOSE) build --no-cache $(API_SERVICES)

docker-build-nest:
	$(COMPOSE) build $(NEST_SERVICES)

docker-build-nest-no-cache:
	$(COMPOSE) build --no-cache $(NEST_SERVICES)

docker-build-no-cache:
	$(COMPOSE) build --no-cache

infra-up:
	$(COMPOSE) up -d $(INFRA_SERVICES)

infra-down:
	$(COMPOSE) stop $(INFRA_SERVICES)

go-test:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/ci/test-go.ps1

go-race:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/ci/test-go-race.ps1

contracts-test:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/ci/test-contracts.ps1

integration-test:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/ci/test-integration.ps1

test-integration: integration-test

e2e-test:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/ci/test-e2e.ps1

test-e2e: e2e-test

smoke-test:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/ci/test-smoke.ps1

test-smoke: smoke-test

go-build:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/ci/build-go.ps1

gateway-run:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/dev/run-go.ps1 -Service gateway

tenant-run:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/dev/run-go.ps1 -Service tenant

usage-run:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/dev/run-go.ps1 -Service usage

project-run:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/dev/run-go.ps1 -Service project

audit-run:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/dev/run-go.ps1 -Service audit

node-test:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/ci/test-node.ps1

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
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/proto/lint.ps1

proto-generate:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/proto/generate.ps1

proto-generate-ts:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/proto/generate-ts.ps1

gateway-swagger:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/ci/generate-gateway-swagger.ps1

gateway-swagger-check:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/ci/generate-gateway-swagger.ps1 -Check

db-migrate:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/db/migrate.ps1

db-migrate-auth:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/db/migrate.ps1 -Service auth

db-migrate-tenant:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/db/migrate.ps1 -Service tenant

db-migrate-billing:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/db/migrate.ps1 -Service billing

db-migrate-usage:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/db/migrate.ps1 -Service usage

db-migrate-project:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/db/migrate.ps1 -Service project

db-migrate-audit:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/db/migrate.ps1 -Service audit

db-migrate-saga:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/db/migrate.ps1 -Service saga

db-migrate-notification:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/db/migrate.ps1 -Service notification

tf-fmt:
	terraform -chdir=infra/terraform fmt -recursive

tf-bootstrap-init:
	terraform -chdir=$(TF_BOOTSTRAP_DIR) init

tf-bootstrap-plan: tf-bootstrap-init
	terraform -chdir=$(TF_BOOTSTRAP_DIR) plan

tf-bootstrap-apply: tf-bootstrap-init
	terraform -chdir=$(TF_BOOTSTRAP_DIR) apply

tf-init:
	terraform -chdir=$(TF_DIR) init

tf-validate:
	terraform -chdir=$(TF_DIR) validate

deploy-plan: tf-init tf-validate
	terraform -chdir=$(TF_DIR) plan

deploy-apply: tf-init tf-validate
	terraform -chdir=$(TF_DIR) apply $(TF_APPLY_ARGS)

deploy-destroy: tf-init
	terraform -chdir=$(TF_DIR) destroy $(TF_DESTROY_ARGS)

deploy-push-images:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/deploy/push-aws-images.ps1 -TerraformDir $(TF_DIR)

deploy-migrate:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/deploy/run-ecs-migrator.ps1 -TerraformDir $(TF_DIR)

deploy-smoke:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/deploy/smoke-aws.ps1 -TerraformDir $(TF_DIR)

aws-setup-files:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -Command "if (-not (Test-Path 'infra/terraform/envs/dev/terraform.tfvars')) { Copy-Item 'infra/terraform/envs/dev/terraform.tfvars.example' 'infra/terraform/envs/dev/terraform.tfvars' }; if (-not (Test-Path 'infra/terraform/bootstrap/terraform.tfvars')) { $$accountId = aws sts get-caller-identity --query Account --output text 2>$$null; if ($$LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($$accountId)) { $$accountId = 'ACCOUNT_ID' }; @('project_name      = \"cloudtenants\"','aws_region        = \"us-east-1\"',\"state_bucket_name = \"\"cloudtenants-terraform-state-$$accountId\"\"\",'lock_table_name   = \"cloudtenants-terraform-locks\"','github_repository = \"Lucascabral95/cloud-tenants\"','github_branch     = \"main\"') | Set-Content -Path 'infra/terraform/bootstrap/terraform.tfvars' -Encoding ascii }; Write-Host 'Terraform local files are ready.'"

aws-bootstrap-init: aws-setup-files tf-bootstrap-init

aws-bootstrap-plan: aws-setup-files tf-bootstrap-plan

aws-bootstrap-apply: aws-setup-files tf-bootstrap-apply

aws-import-github-oidc: aws-setup-files tf-bootstrap-init
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -Command "$$accountId = aws sts get-caller-identity --query Account --output text; if ($$LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($$accountId)) { throw 'Could not read AWS account id.' }; $$providerArn = \"arn:aws:iam::$${accountId}:oidc-provider/token.actions.githubusercontent.com\"; terraform -chdir='$(TF_BOOTSTRAP_DIR)' import aws_iam_openid_connect_provider.github $$providerArn"

aws-first-time-setup: aws-bootstrap-apply aws-print-github-role

aws-print-github-role:
	terraform -chdir=$(TF_BOOTSTRAP_DIR) output -raw github_deploy_role_arn

aws-infra-init: tf-init

aws-infra-validate: tf-validate

aws-plan: aws-setup-files deploy-plan

aws-sync-dev-foundation: aws-setup-files
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/deploy/sync-aws-foundation-state.ps1 -TerraformDir $(TF_DIR)

aws-sync-stripe-vars: aws-setup-files
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/deploy/sync-stripe-tfvars.ps1

aws-apply: aws-setup-files
	$(MAKE) aws-sync-stripe-vars
	$(MAKE) tf-init
	$(MAKE) tf-validate
	$(MAKE) aws-sync-dev-foundation
	terraform -chdir=$(TF_DIR) apply $(TF_APPLY_ARGS)

aws-apply-ecr: aws-setup-files
	$(MAKE) tf-init
	$(MAKE) tf-validate
	$(MAKE) aws-sync-dev-foundation
	terraform -chdir=$(TF_DIR) apply -target=module.ecr -auto-approve

aws-deploy-plan: aws-plan

aws-deploy-apply: aws-setup-files
	$(MAKE) aws-apply TF_APPLY_ARGS=-auto-approve

aws-push-images: deploy-push-images

aws-run-migrations: deploy-migrate

aws-redeploy-services: aws-setup-files
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/deploy/redeploy-ecs-services.ps1 -TerraformDir $(TF_DIR)

aws-smoke-test: deploy-smoke

aws-deploy:
	$(MAKE) aws-apply-ecr
	$(MAKE) aws-push-images
	$(MAKE) aws-deploy-apply
	$(MAKE) aws-run-migrations
	$(MAKE) aws-redeploy-services
	$(MAKE) aws-smoke-test
	$(MAKE) aws-print-urls

aws-detach-ecr-state: aws-setup-files
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/deploy/detach-ecr-state.ps1 -TerraformDir $(TF_DIR)

aws-force-unlock: aws-setup-files
	terraform -chdir=$(TF_DIR) force-unlock -force $(LOCK_ID)

aws-print-urls:
	terraform -chdir=$(TF_DIR) output web_url
	terraform -chdir=$(TF_DIR) output gateway_url

docker-build-db-migrator:
	docker build -f infra/docker/db-migrator/Dockerfile -t cloudtenants-db-migrator:local .

clean:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/dev/clean.ps1

clean-deps:
	$(POWERSHELL) -NoProfile -ExecutionPolicy Bypass -File scripts/dev/clean.ps1 -IncludeDependencies

test: go-test node-test contracts-test

# IMPORTANTE!!!!
# Destruir y construir toda la infraestructura desde cero
aws-destroy: aws-setup-files
	$(MAKE) tf-init
	$(MAKE) aws-sync-dev-foundation
	$(MAKE) aws-detach-ecr-state
	$(MAKE) deploy-destroy TF_DESTROY_ARGS=-auto-approve

# Crear solo la infraestructura (sin destruir primero)
aws-create-infra:
	$(MAKE) aws-deploy

# (Destruir y crear desde cero)
aws-create-from-zero:
	$(MAKE) aws-destroy
	$(MAKE) aws-deploy
