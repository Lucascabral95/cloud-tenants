param(
  [string]$TerraformDir = "infra/terraform/envs/dev",
  [string]$Prefix = "cloudtenants-dev",
  [string]$Region = $(if ($env:AWS_REGION) { $env:AWS_REGION } else { "us-east-1" })
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

. (Join-Path $PSScriptRoot "aws-deploy-common.ps1")

$tfDir = Resolve-TerraformDir -ScriptRoot $PSScriptRoot -TerraformDir $TerraformDir

Require-Command "terraform"
Require-Command "aws"

if (-not (Test-Path -LiteralPath $tfDir)) {
  throw "Terraform directory not found: $tfDir"
}

function Import-IfPresent {
  param(
    [Parameter(Mandatory = $true)][string]$Address,
    [Parameter(Mandatory = $true)][string]$Id
  )

  Import-TerraformStateIfNeeded -TerraformDir $tfDir -Address $Address -Id $Id
}

function Sync-SecurityGroup {
  param(
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][string]$Address,
    [string]$VpcId
  )

  if ([string]::IsNullOrWhiteSpace($VpcId)) {
    return
  }

  $groupId = Get-AwsText -Region $Region -Arguments @(
    "ec2",
    "describe-security-groups",
    "--filters",
    "Name=group-name,Values=$Name",
    "Name=vpc-id,Values=$VpcId",
    "--query",
    "SecurityGroups[0].GroupId"
  )

  if (-not $groupId) {
    return
  }

  Import-IfPresent -Address $Address -Id $groupId
}

function Sync-EcrRepository {
  param(
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][string]$Address
  )

  $repositoryName = "$Prefix/$Name"
  $existingRepository = Get-AwsText -Region $Region -Arguments @(
    "ecr",
    "describe-repositories",
    "--repository-names",
    $repositoryName,
    "--query",
    "repositories[0].repositoryName"
  )

  if (-not $existingRepository) {
    return
  }

  Import-IfPresent -Address $Address -Id $repositoryName
}

$vpcId = Get-TerraformRawOutputOrNull -TerraformDir $tfDir -Name "vpc_id"

foreach ($repository in @(
  "web",
  "gateway",
  "auth-service",
  "tenant-service",
  "billing-service",
  "usage-service",
  "project-service",
  "audit-service",
  "saga-orchestrator",
  "db-migrator"
)) {
  Sync-EcrRepository -Name $repository -Address "module.ecr.aws_ecr_repository.this[`"$repository`"]"
}

foreach ($group in @(
  @{ Name = "$Prefix-alb"; Address = "module.security.aws_security_group.alb" },
  @{ Name = "$Prefix-ecs"; Address = "module.security.aws_security_group.ecs" },
  @{ Name = "$Prefix-rds"; Address = "module.security.aws_security_group.rds" },
  @{ Name = "$Prefix-cache"; Address = "module.security.aws_security_group.cache" },
  @{ Name = "$Prefix-mq"; Address = "module.security.aws_security_group.mq" }
)) {
  Sync-SecurityGroup -Name $group.Name -Address $group.Address -VpcId $vpcId
}

Write-Host "AWS dev foundation recovery complete."
