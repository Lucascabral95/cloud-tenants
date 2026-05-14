# Visual Architecture Diagrams

This page documents the visual architecture assets stored in `public/assets/img`. These diagrams complement the text architecture documents and are useful for reviewers who need to understand runtime boundaries quickly.

## AWS Infrastructure Architecture

![CloudTenants AWS infrastructure architecture](../../public/assets/img/cloud-tenants-infra-aws.png)

This diagram represents the Terraform-managed AWS development environment:

- Public entry through an Application Load Balancer.
- ECS Fargate services for the Next.js web app, Go Gateway, backend microservices, and one-off database migrator task.
- Private data layer with RDS PostgreSQL, ElastiCache Redis, and Amazon MQ for RabbitMQ.
- Secrets Manager runtime configuration injected into ECS tasks.
- ECR-backed image deployment flow.
- CloudWatch Logs for ECS/container operational logs.
- Terraform remote state in S3 with DynamoDB locking.
- Stripe integration through hosted Checkout, Customer Portal, and signed webhooks.

Use this diagram when explaining deployment topology, AWS resource ownership, network boundaries, and how Stripe reaches the application through the public ALB.

## Observability Architecture

![CloudTenants observability architecture](../../public/assets/img/cloud-tenants-obserbabilidad.png)

This diagram represents the intended observability model for the platform:

- Metrics exposed by the web, Gateway, services, and migrator surfaces.
- Logs emitted by services, containers, and runtime tasks.
- Distributed tracing through OpenTelemetry and Tempo-compatible trace storage.
- Business audit events persisted through the Audit service and audit database.
- Correlation context propagated across requests, logs, traces, domain events, and audit events.

Use this diagram when explaining how the system can be investigated across metrics, logs, traces, and immutable business audit records.

## Diagram Ownership

- The infrastructure diagram should stay aligned with Terraform modules under `infra/terraform`.
- The observability diagram should stay aligned with runtime telemetry endpoints, logging behavior, and any active observability stack in local or AWS deployments.
- If a component is reserved for a later phase, label it as reserved rather than active.
- If a diagram includes generated AWS resources, avoid hardcoding account-specific identifiers unless the image is explicitly environment-specific.
