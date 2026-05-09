# AWS Deployment Runbook

CloudTenants deploys to AWS as a staging-grade ECS Fargate environment managed by Terraform.

## Prerequisites

- AWS CLI authenticated locally or GitHub OIDC configured.
- Terraform `>= 1.8`.
- Docker available for building images.
- A reviewed `infra/terraform/envs/dev/terraform.tfvars`.

## Bootstrap

Run this once per AWS account to create remote state and the GitHub deploy role:

```powershell
terraform -chdir=infra/terraform/bootstrap init
terraform -chdir=infra/terraform/bootstrap apply
```

Use the `backend_config` output to configure the S3 backend in `infra/terraform/envs/dev/providers.tf` when the account is ready for remote state.

## Deploy

```powershell
make tf-init
make tf-validate
make deploy-plan
make deploy-apply
make deploy-migrate
make deploy-smoke
```

The first apply creates ECR repositories, RDS, MQ, Redis, ECS, ALB, IAM roles and Secrets Manager entries. Container images must be pushed to ECR before ECS services can run successfully.

## Database Migrations

Migrations run as an ECS Fargate one-off task through `make deploy-migrate`.

- Terraform does not execute SQL.
- The migrator creates service-owned databases when missing.
- `schema_migrations` checksums are enforced.
- A changed migration that was already applied fails the task and stops the deploy.

## Public Entrypoints

- Web: Terraform output `web_url`.
- Gateway: Terraform output `gateway_url`.

All backend services, RDS, Redis and RabbitMQ remain private inside the VPC.

## CI/CD

`.github/workflows/deploy-dev.yml` is manual and expects:

- GitHub environment `dev`.
- Secret `AWS_DEPLOY_ROLE_ARN`.
- Optional variable `AWS_REGION`.

The workflow builds images, pushes them to ECR, applies Terraform, runs migrations, forces ECS redeployment and runs smoke checks.
