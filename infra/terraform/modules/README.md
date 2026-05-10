# Terraform Modules

Reusable AWS modules for CloudTenants:

- `alb`: public load balancer and target groups.
- `cache`: private ElastiCache Redis OSS replication group.
- `ecs`: ECS cluster, task definitions, services and one-off tasks.
- `mq-rabbitmq`: private Amazon MQ for RabbitMQ broker.
- `network`: VPC, subnets, routing and NAT.
- `rds-postgres`: private PostgreSQL instance.
- `secrets`: runtime secrets and service secret references.
- `security`: security groups and network boundaries.
