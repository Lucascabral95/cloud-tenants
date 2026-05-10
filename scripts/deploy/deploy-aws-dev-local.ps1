param(
  [string]$TerraformDir = "infra/terraform/envs/dev",
  [string]$Region = $(if ($env:AWS_REGION) { $env:AWS_REGION } else { "us-east-1" }),
  [string]$ImageTag = "",
  [switch]$ResetFirst
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

. (Join-Path $PSScriptRoot "aws-deploy-common.ps1")

$repoRoot = Get-RepoRoot -ScriptRoot $PSScriptRoot
$tfDir = Resolve-TerraformDir -ScriptRoot $PSScriptRoot -TerraformDir $TerraformDir
$terraformRoot = Join-Path $repoRoot "infra/terraform"
$devTfvarsPath = Join-Path $tfDir "terraform.tfvars"
$devTfvarsExamplePath = Join-Path $tfDir "terraform.tfvars.example"
$resolvedImageTag = Get-DeployImageTag -RepoRoot $repoRoot -ExplicitTag $ImageTag

function Write-Step {
  param([Parameter(Mandatory = $true)][string]$Message)
  Write-Host ""
  Write-Host "==> $Message"
}

function Ensure-DevTfvarsFile {
  if (Test-Path -LiteralPath $devTfvarsPath) {
    return
  }

  if (-not (Test-Path -LiteralPath $devTfvarsExamplePath)) {
    throw "Could not find Terraform example variables at $devTfvarsExamplePath."
  }

  Copy-Item -LiteralPath $devTfvarsExamplePath -Destination $devTfvarsPath
  Write-Host "Created $devTfvarsPath from terraform.tfvars.example."
}

function Assert-DevTfvarsCompatible {
  $tfvarsContent = Get-Content -LiteralPath $devTfvarsPath -Raw
  if ($tfvarsContent -match 'rds_instance_class\s*=\s*"db\.t4g\.small"') {
    throw "Unsupported RDS instance class detected in $devTfvarsPath. Set rds_instance_class to db.t3.micro or regenerate the file from terraform.tfvars.example."
  }
}

function Ensure-AwsIdentity {
  try {
    $arn = Get-AwsText -Region $Region -Arguments @("sts", "get-caller-identity", "--query", "Arn")
  }
  catch {
    $message = $_.Exception.Message
    if ($message -like "*Could not connect to the endpoint URL*") {
      throw "Could not reach AWS STS in region $Region. Check internet access, VPN/proxy settings, firewall rules, and AWS_REGION."
    }

    if ($message -like "*Failed to connect to proxy URL*") {
      throw "AWS CLI could not reach AWS through the configured proxy. Check your proxy settings before running the deploy."
    }

    if ($message -like "*Unable to locate credentials*") {
      throw "AWS credentials are not configured for this terminal."
    }

    if ($message -like "*The config profile*could not be found*") {
      throw "The AWS profile selected in this terminal does not exist. Check AWS_PROFILE."
    }

    if ($message -like "*ExpiredToken*") {
      throw "AWS credentials for this terminal are expired. Refresh them and retry."
    }

    if ($message -like "*InvalidClientTokenId*" -or $message -like "*UnrecognizedClientException*") {
      throw "AWS credentials are invalid for this terminal. Refresh them and retry."
    }

    throw "Could not verify AWS identity. $message"
  }

  if ([string]::IsNullOrWhiteSpace($arn)) {
    throw "Could not verify AWS identity. AWS STS returned an empty identity for region $Region."
  }

  Write-Host "AWS identity: $($arn.Trim())"
}

function Ensure-DockerDaemon {
  & docker info *> $null
  if ($LASTEXITCODE -ne 0) {
    throw "Docker daemon is not available."
  }
}

function Remove-LocalOnlyResourcesFromTerraformState {
  $stateList = Invoke-TerraformCli -TerraformDir $tfDir -Arguments @("state", "list") -IgnoreErrors -TimeoutSeconds 60
  if ([string]::IsNullOrWhiteSpace($stateList)) {
    return
  }

  $localOnlyAddresses = @(
    $stateList -split "(`r`n|`n|`r)" |
      ForEach-Object { $_.Trim() } |
      Where-Object {
        $_ -like "module.ecr.*" -or
        $_ -like "module.cache.*" -or
        $_ -like "module.rabbitmq.*" -or
        $_ -eq "module.security.aws_security_group.cache" -or
        $_ -eq "module.security.aws_security_group.mq"
      }
  )

  foreach ($address in $localOnlyAddresses) {
    Write-Host "Remove legacy/local-only resource from Terraform state -> $address"
    Invoke-TerraformCli -TerraformDir $tfDir -Arguments @("state", "rm", $address) -TimeoutSeconds 120 | Out-Null
  }
}

Require-Command "aws"
Require-Command "docker"
Require-Command "terraform"

if (-not (Test-Path -LiteralPath $tfDir)) {
  throw "Terraform directory not found: $tfDir"
}

Write-Step "Preflight"
Ensure-DevTfvarsFile
Assert-DevTfvarsCompatible
Ensure-AwsIdentity
Ensure-DockerDaemon

Write-Step "Terraform init, validate and fmt-check"
Invoke-Checked -ErrorMessage "Terraform init failed." -Command {
  Invoke-TerraformCli -TerraformDir $tfDir -Arguments @("init", "-reconfigure") | Out-Null
}
Invoke-Checked -ErrorMessage "Terraform validate failed." -Command {
  Invoke-TerraformCli -TerraformDir $tfDir -Arguments @("validate") | Out-Null
}
Invoke-Checked -ErrorMessage "Terraform fmt check failed." -Command {
  Invoke-TerraformCli -TerraformDir $terraformRoot -Arguments @("fmt", "-check", "-recursive") | Out-Null
}

Write-Step "Simplify Terraform state"
Remove-LocalOnlyResourcesFromTerraformState

if ($ResetFirst) {
  Write-Step "Reset partial AWS dev resources"
  try {
    & (Join-Path $PSScriptRoot "cleanup-aws-dev.ps1") -Region $Region
  }
  catch {
    throw "AWS dev cleanup failed. $($_.Exception.Message)"
  }
}

Write-Step "Build and push images to ECR"
try {
  & (Join-Path $PSScriptRoot "push-aws-images.ps1") -TerraformDir $TerraformDir -Region $Region -Tag $resolvedImageTag
}
catch {
  throw "Docker build/push to ECR failed. $($_.Exception.Message)"
}

Write-Step "Apply Terraform with the resolved image tag"
Write-Host "This step creates or updates RDS, ECS Fargate, ALB, networking and secrets. Dev no longer provisions RabbitMQ or Redis."
Invoke-Checked -ErrorMessage "Terraform apply failed." -Command {
  Invoke-TerraformCli -TerraformDir $tfDir -Arguments @("apply", "-auto-approve") -TimeoutSeconds 7200 | Out-Null
}

Write-Step "Run database migrations"
try {
  & (Join-Path $PSScriptRoot "run-ecs-migrator.ps1") -TerraformDir $TerraformDir -Region $Region
}
catch {
  throw "AWS database migrations failed. $($_.Exception.Message)"
}

Write-Step "Redeploy ECS services"
try {
  & (Join-Path $PSScriptRoot "redeploy-ecs-services.ps1") -TerraformDir $TerraformDir
}
catch {
  throw "AWS ECS service redeploy failed. $($_.Exception.Message)"
}

Write-Step "Smoke test"
try {
  & (Join-Path $PSScriptRoot "smoke-aws.ps1") -TerraformDir $TerraformDir
}
catch {
  throw "AWS smoke test failed. $($_.Exception.Message)"
}

$outputs = Get-TerraformOutputs -TerraformDir $tfDir
$webUrl = $outputs.web_url.value
$gatewayUrl = $outputs.gateway_url.value

Write-Host ""
Write-Host "AWS dev deploy completed successfully."
Write-Host "Image tag: $resolvedImageTag"
Write-Host "Web URL: $webUrl"
Write-Host "Gateway URL: $gatewayUrl"
