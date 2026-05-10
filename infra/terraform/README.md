# CloudTenants Terraform

Terraform owns the AWS infrastructure required to run CloudTenants as a staging-grade environment:

- ECS Fargate for the web app, gateway and backend services.
- ECR repositories are created on demand by the image push step before Terraform applies runtime resources.
- One private RDS PostgreSQL instance with one database per service.
- One private ElastiCache Redis OSS replication group.
- One private Amazon MQ for RabbitMQ broker.
- Secrets Manager for database URLs, internal tokens and runtime secrets.
- ALB, CloudWatch logs and Cloud Map service discovery for runtime operations.

Application database migrations are intentionally not executed by Terraform. They run through a dedicated ECS task so Terraform state stays focused on cloud resources.

## Layout

- `bootstrap`: one-time remote state and GitHub OIDC bootstrap.
- `envs/dev`: first deployable AWS environment.
- `modules`: reusable infrastructure modules.

## Typical Flow

```powershell
make aws-plan
make aws-deploy
```

To tear the dev environment down, use `make aws-destroy`.
