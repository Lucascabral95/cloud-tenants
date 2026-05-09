#!/usr/bin/env bash

set -euo pipefail

TF_DIR="${TF_DIR:-infra/terraform/envs/dev}"
PREFIX="${PREFIX:-cloudtenants-dev}"
SECRET_PREFIX="${SECRET_PREFIX:-/cloudtenants/dev}"

state_has() {
  local address="$1"
  terraform -chdir="$TF_DIR" state show "$address" >/dev/null 2>&1
}

should_import() {
  local value="${1:-}"
  [[ -n "$value" && "$value" != "None" && "$value" != "null" ]]
}

import_if_needed() {
  local address="$1"
  local id="$2"

  if state_has "$address"; then
    return 0
  fi

  terraform -chdir="$TF_DIR" import "$address" "$id"
}

aws_query_text() {
  local service="$1"
  shift

  aws "$service" "$@" --output text 2>/dev/null || true
}

# ECR repositories
for service in web gateway auth-service tenant-service billing-service usage-service project-service audit-service saga-orchestrator db-migrator; do
  repo="${PREFIX}/${service}"
  address="module.ecr.aws_ecr_repository.this[\"${service}\"]"

  if ! should_import "$(aws_query_text ecr describe-repositories --repository-names "$repo" --query 'repositories[0].repositoryName')"; then
    aws ecr create-repository \
      --repository-name "$repo" \
      --image-scanning-configuration scanOnPush=true \
      --encryption-configuration encryptionType=AES256 \
      >/dev/null
  fi

  import_if_needed "$address" "$repo"
done

# ALB and listeners
lb_arn="$(aws_query_text elbv2 describe-load-balancers --names "${PREFIX}-alb" --query 'LoadBalancers[0].LoadBalancerArn')"
if should_import "$lb_arn"; then
  import_if_needed "module.alb.aws_lb.this" "$lb_arn"

  listener_http_arn="$(aws_query_text elbv2 describe-listeners --load-balancer-arn "$lb_arn" --query 'Listeners[?Port==`80`].ListenerArn | [0]')"
  if should_import "$listener_http_arn"; then
    import_if_needed "module.alb.aws_lb_listener.http" "$listener_http_arn"

    api_rule_arn="$(aws_query_text elbv2 describe-rules --listener-arn "$listener_http_arn" --query 'Rules[?Priority==`10`].RuleArn | [0]')"
    if should_import "$api_rule_arn"; then
      import_if_needed "module.alb.aws_lb_listener_rule.api" "$api_rule_arn"
    fi
  fi
fi

web_tg_arn="$(aws_query_text elbv2 describe-target-groups --names "${PREFIX}-web" --query 'TargetGroups[0].TargetGroupArn')"
if should_import "$web_tg_arn"; then
  import_if_needed "module.alb.aws_lb_target_group.web" "$web_tg_arn"
fi

gateway_tg_arn="$(aws_query_text elbv2 describe-target-groups --names "${PREFIX}-gateway" --query 'TargetGroups[0].TargetGroupArn')"
if should_import "$gateway_tg_arn"; then
  import_if_needed "module.alb.aws_lb_target_group.gateway" "$gateway_tg_arn"
fi

# Cache
cache_subnet_group="${PREFIX}-cache"
if should_import "$(aws_query_text elasticache describe-cache-subnet-groups --cache-subnet-group-name "$cache_subnet_group" --query 'CacheSubnetGroups[0].CacheSubnetGroupName')"; then
  import_if_needed "module.cache.aws_elasticache_subnet_group.this" "$cache_subnet_group"
fi

cache_replication_group="${PREFIX}-cache"
if should_import "$(aws_query_text elasticache describe-replication-groups --replication-group-id "$cache_replication_group" --query 'ReplicationGroups[0].ReplicationGroupId')"; then
  import_if_needed "module.cache.aws_elasticache_replication_group.this" "$cache_replication_group"
fi

# ECS/IAM foundation
ecs_cluster_name="${PREFIX}-cluster"
if should_import "$(aws_query_text ecs describe-clusters --clusters "$ecs_cluster_name" --query 'clusters[0].clusterName')"; then
  import_if_needed "module.ecs.aws_ecs_cluster.this" "$ecs_cluster_name"
fi

exec_role_name="${PREFIX}-ecs-execution"
if should_import "$(aws_query_text iam get-role --role-name "$exec_role_name" --query 'Role.RoleName')"; then
  import_if_needed "module.ecs.aws_iam_role.execution" "$exec_role_name"

  exec_policy_attachment="arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
  if should_import "$(aws_query_text iam list-attached-role-policies --role-name "$exec_role_name" --query "AttachedPolicies[?PolicyArn=='${exec_policy_attachment}'].PolicyArn | [0]")"; then
    import_if_needed "module.ecs.aws_iam_role_policy_attachment.execution_managed" "${exec_role_name}/${exec_policy_attachment}"
  fi

  exec_inline_policy_name="${PREFIX}-ecs-secrets"
  if should_import "$(aws_query_text iam get-role-policy --role-name "$exec_role_name" --policy-name "$exec_inline_policy_name" --query 'PolicyName')"; then
    import_if_needed "module.ecs.aws_iam_role_policy.execution_secrets" "${exec_role_name}:${exec_inline_policy_name}"
  fi
fi

task_role_name="${PREFIX}-ecs-task"
if should_import "$(aws_query_text iam get-role --role-name "$task_role_name" --query 'Role.RoleName')"; then
  import_if_needed "module.ecs.aws_iam_role.task" "$task_role_name"

  task_inline_policy_name="${PREFIX}-ecs-exec"
  if should_import "$(aws_query_text iam get-role-policy --role-name "$task_role_name" --policy-name "$task_inline_policy_name" --query 'PolicyName')"; then
    import_if_needed "module.ecs.aws_iam_role_policy.task_exec" "${task_role_name}:${task_inline_policy_name}"
  fi
fi

namespace_name="dev.cloudtenants.local"
namespace_id="$(aws_query_text servicediscovery list-namespaces --query "Namespaces[?Name=='${namespace_name}'].Id | [0]")"
if should_import "$namespace_id"; then
  import_if_needed "module.ecs.aws_service_discovery_private_dns_namespace.this" "$namespace_id"
fi

for service in web gateway auth-service tenant-service billing-service usage-service project-service audit-service saga-orchestrator; do
  log_group_name="/ecs/${PREFIX}/${service}"
  if should_import "$(aws_query_text logs describe-log-groups --log-group-name-prefix "$log_group_name" --query "logGroups[?logGroupName=='${log_group_name}'].logGroupName | [0]")"; then
    import_if_needed "module.ecs.aws_cloudwatch_log_group.service[\"${service}\"]" "$log_group_name"
  fi
done

task_log_group_name="/ecs/${PREFIX}/db-migrator"
if should_import "$(aws_query_text logs describe-log-groups --log-group-name-prefix "$task_log_group_name" --query "logGroups[?logGroupName=='${task_log_group_name}'].logGroupName | [0]")"; then
  import_if_needed "module.ecs.aws_cloudwatch_log_group.task[\"db-migrator\"]" "$task_log_group_name"
fi

# RDS
rds_subnet_group="${PREFIX}-postgres"
if should_import "$(aws_query_text rds describe-db-subnet-groups --db-subnet-group-name "$rds_subnet_group" --query 'DBSubnetGroups[0].DBSubnetGroupName')"; then
  import_if_needed "module.rds.aws_db_subnet_group.this" "$rds_subnet_group"
fi

rds_parameter_group="${PREFIX}-postgres17"
if should_import "$(aws_query_text rds describe-db-parameter-groups --db-parameter-group-name "$rds_parameter_group" --query 'DBParameterGroups[0].DBParameterGroupName')"; then
  import_if_needed "module.rds.aws_db_parameter_group.this" "$rds_parameter_group"
fi

rds_identifier="${PREFIX}-postgres"
if should_import "$(aws_query_text rds describe-db-instances --db-instance-identifier "$rds_identifier" --query 'DBInstances[0].DBInstanceIdentifier')"; then
  import_if_needed "module.rds.aws_db_instance.this" "$rds_identifier"
fi

# Secrets Manager secrets
for service in gateway auth-service tenant-service billing-service usage-service project-service audit-service saga-orchestrator db-migrator; do
  secret_name="${SECRET_PREFIX}/${service}"
  secret_arn="$(aws_query_text secretsmanager describe-secret --secret-id "$secret_name" --query 'ARN')"
  if should_import "$secret_arn"; then
    import_if_needed "module.secrets.aws_secretsmanager_secret.service[\"${service}\"]" "$secret_name"
  fi
done
