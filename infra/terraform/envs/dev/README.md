# Dev AWS Environment

This environment is a staging-like deployment target for CloudTenants. It is intentionally production-shaped but cost-conscious:

- Fargate services run in private subnets.
- The ALB is the only public entrypoint.
- RDS, MQ and Redis are private.
- Secrets are injected from AWS Secrets Manager.
- Database migrations run as an ECS one-off task.

Copy `terraform.tfvars.example` to `terraform.tfvars` and set the values for your AWS account before applying.
