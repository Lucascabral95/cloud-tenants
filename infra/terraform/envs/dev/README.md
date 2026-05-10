# Dev AWS Environment

This environment is a staging-like deployment target for CloudTenants. It is intentionally production-shaped but cost-conscious:

- Fargate services run in private subnets.
- The ALB is the only public entrypoint.
- RDS is private and shared by service-specific databases.
- ElastiCache Redis and Amazon MQ RabbitMQ stay private inside the VPC.
- Secrets are injected from AWS Secrets Manager.
- Database migrations run as an ECS one-off task after Terraform apply.

Use `make aws-plan` to preview changes, `make aws-apply` for a direct Terraform apply, and `make aws-deploy` for the full image push + apply + migration + smoke flow.
