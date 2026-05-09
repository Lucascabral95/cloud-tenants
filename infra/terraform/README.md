# CloudTenants Terraform

Terraform owns the AWS infrastructure required to run CloudTenants as a staging-grade environment:

- ECS Fargate for the web app, gateway and backend services.
- ECR repositories for deployable container images.
- One private RDS PostgreSQL instance with one database per service.
- Secrets Manager for database URLs, internal tokens and runtime secrets.
- Amazon MQ for RabbitMQ-compatible messaging.
- ElastiCache for the usage service cache.
- ALB, CloudWatch logs and service discovery for runtime operations.

Application database migrations are intentionally not executed by Terraform. They run through a dedicated ECS task so Terraform state stays focused on cloud resources.

## Layout

- `bootstrap`: one-time remote state and GitHub OIDC bootstrap.
- `envs/dev`: first deployable AWS environment.
- `modules`: reusable infrastructure modules.

## Typical Flow

```powershell
make tf-init
make tf-validate
make deploy-plan
make deploy-apply
make deploy-migrate
make deploy-smoke
```

The deployment expects container images to exist in the ECR repositories referenced by Terraform.
