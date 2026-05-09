param(
  [string]$TerraformDir = "infra/terraform/envs/dev"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$tfDir = Join-Path $repoRoot $TerraformDir

function Require-Command {
  param([Parameter(Mandatory = $true)][string]$Name)

  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "$Name is required but was not found on PATH."
  }
}

Require-Command "terraform"
Require-Command "aws"

$outputsJson = & terraform -chdir=$tfDir output -json
if ($LASTEXITCODE -ne 0) {
  throw "Could not read Terraform outputs from $tfDir."
}

$outputs = $outputsJson | ConvertFrom-Json
$cluster = $outputs.ecs_cluster_name.value
$taskDefinition = $outputs.db_migrator_task_definition_arn.value
$subnets = $outputs.ecs_private_subnet_ids.value
$securityGroups = $outputs.ecs_security_group_ids.value

$networkConfiguration = "awsvpcConfiguration={subnets=[$($subnets -join ',')],securityGroups=[$($securityGroups -join ',')],assignPublicIp=DISABLED}"

Write-Host "Running database migrator task on ECS cluster $cluster..."
$runOutput = & aws ecs run-task `
  --cluster $cluster `
  --launch-type FARGATE `
  --task-definition $taskDefinition `
  --network-configuration $networkConfiguration `
  --count 1 `
  --query "tasks[0].taskArn" `
  --output text

if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($runOutput) -or $runOutput -eq "None") {
  throw "Could not start database migrator task."
}

$taskArn = $runOutput.Trim()
& aws ecs wait tasks-stopped --cluster $cluster --tasks $taskArn
if ($LASTEXITCODE -ne 0) {
  throw "Database migrator task did not stop cleanly."
}

$exitCode = & aws ecs describe-tasks `
  --cluster $cluster `
  --tasks $taskArn `
  --query "tasks[0].containers[0].exitCode" `
  --output text

if ($LASTEXITCODE -ne 0) {
  throw "Could not read database migrator task exit code."
}

if ($exitCode -ne "0") {
  throw "Database migrator task failed with exit code $exitCode."
}

Write-Host "Database migrator task completed successfully."
