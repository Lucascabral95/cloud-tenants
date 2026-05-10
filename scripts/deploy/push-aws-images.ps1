param(
  [string]$TerraformDir = "infra/terraform/envs/dev",
  [string]$Tag = "",
  [string]$Region = $(if ($env:AWS_REGION) { $env:AWS_REGION } else { "us-east-1" })
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

. (Join-Path $PSScriptRoot "aws-deploy-common.ps1")

$repoRoot = Get-RepoRoot -ScriptRoot $PSScriptRoot
$tfDir = Resolve-TerraformDir -ScriptRoot $PSScriptRoot -TerraformDir $TerraformDir

Require-Command "aws"
Require-Command "docker"
Require-Command "terraform"

function Get-DockerCommandPath {
  return (Get-Command docker -ErrorAction Stop).Source
}

function Get-DockerConfigDirectory {
  if (-not [string]::IsNullOrWhiteSpace($env:DOCKER_CONFIG)) {
    return $env:DOCKER_CONFIG
  }

  return (Join-Path $repoRoot ".tmp/docker-config")
}

function Set-EcrDockerAuth {
  param(
    [Parameter(Mandatory = $true)][string]$Registry,
    [Parameter(Mandatory = $true)][string]$Password
  )

  $dockerConfigDir = Get-DockerConfigDirectory
  New-Item -ItemType Directory -Force -Path $dockerConfigDir | Out-Null

  $dockerConfigPath = Join-Path $dockerConfigDir "config.json"
  $config = [PSCustomObject]@{
    auths = [PSCustomObject]@{}
  }

  if (Test-Path -LiteralPath $dockerConfigPath) {
    $existing = Get-Content -LiteralPath $dockerConfigPath -Raw
    if (-not [string]::IsNullOrWhiteSpace($existing)) {
      $config = $existing | ConvertFrom-Json
    }
  }

  if (-not $config.PSObject.Properties["auths"]) {
    $config | Add-Member -NotePropertyName "auths" -NotePropertyValue ([PSCustomObject]@{})
  }

  $authValue = [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("AWS:$($Password.Trim())"))
  if ($config.auths.PSObject.Properties[$Registry]) {
    $config.auths.PSObject.Properties.Remove($Registry)
  }

  $config.auths | Add-Member -NotePropertyName $Registry -NotePropertyValue ([PSCustomObject]@{ auth = $authValue })
  $config | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $dockerConfigPath -Encoding ascii
  Write-Host "Wrote ECR auth to $dockerConfigPath."
}

if ([string]::IsNullOrWhiteSpace($Tag) -and -not [string]::IsNullOrWhiteSpace($env:AWS_IMAGE_TAG)) {
  $Tag = $env:AWS_IMAGE_TAG
}

$resolvedTag = Get-DeployImageTag -RepoRoot $repoRoot -ExplicitTag $Tag
$services = @(
  @{ Name = "web"; Dockerfile = "apps/web/Dockerfile"; Context = "apps/web" },
  @{ Name = "gateway"; Dockerfile = "apps/gateway/Dockerfile"; Context = "apps/gateway" },
  @{ Name = "auth-service"; Dockerfile = "apps/auth-service/Dockerfile"; Context = "apps/auth-service" },
  @{ Name = "tenant-service"; Dockerfile = "apps/tenant-service/Dockerfile"; Context = "apps/tenant-service" },
  @{ Name = "billing-service"; Dockerfile = "apps/billing-service/Dockerfile"; Context = "apps/billing-service" },
  @{ Name = "usage-service"; Dockerfile = "apps/usage-service/Dockerfile"; Context = "apps/usage-service" },
  @{ Name = "project-service"; Dockerfile = "apps/project-service/Dockerfile"; Context = "apps/project-service" },
  @{ Name = "audit-service"; Dockerfile = "apps/audit-service/Dockerfile"; Context = "apps/audit-service" },
  @{ Name = "saga-orchestrator"; Dockerfile = "apps/saga-orchestrator/Dockerfile"; Context = "apps/saga-orchestrator" },
  @{ Name = "db-migrator"; Dockerfile = "infra/docker/db-migrator/Dockerfile"; Context = "." }
)

function Get-TfvarsStringValue {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [Parameter(Mandatory = $true)][string]$Name,
    [Parameter(Mandatory = $true)][string]$Default
  )

  if (-not (Test-Path -LiteralPath $Path)) {
    return $Default
  }

  $content = Get-Content -LiteralPath $Path -Raw
  $match = [regex]::Match($content, "(?m)^\s*$([regex]::Escape($Name))\s*=\s*`"([^`"]+)`"")
  if (-not $match.Success) {
    return $Default
  }

  return $match.Groups[1].Value
}

$tfvarsPath = Join-Path $tfDir "terraform.tfvars"
$projectName = Get-TfvarsStringValue -Path $tfvarsPath -Name "project_name" -Default "cloudtenants"
$environment = Get-TfvarsStringValue -Path $tfvarsPath -Name "environment" -Default "dev"
$namePrefix = "$projectName-$environment"
$accountId = Get-AwsText -Region $Region -Arguments @("sts", "get-caller-identity", "--query", "Account")
if ([string]::IsNullOrWhiteSpace($accountId)) {
  throw "Could not read AWS account id."
}

$registry = "$accountId.dkr.ecr.$Region.amazonaws.com"
Write-Host "Logging in to ECR registry $registry..."
$password = & aws ecr get-login-password --region $Region
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($password)) {
  throw "Could not get ECR login password."
}

Set-EcrDockerAuth -Registry $registry -Password $password

$imageTags = @{}
foreach ($service in $services) {
  $name = $service.Name
  $repositoryName = "$namePrefix/$name"
  $repository = "$registry/$repositoryName"
  $existingRepository = Get-AwsText -Region $Region -Arguments @("ecr", "describe-repositories", "--repository-names", $repositoryName, "--query", "repositories[0].repositoryName")
  if (-not $existingRepository) {
    Write-Host "Create ECR repository $repositoryName"
    Invoke-AwsCli -Region $Region -OutputFormat "none" -Arguments @(
      "ecr",
      "create-repository",
      "--repository-name",
      $repositoryName,
      "--image-scanning-configuration",
      "scanOnPush=true",
      "--encryption-configuration",
      "encryptionType=AES256"
    ) | Out-Null
  }

  $dockerfile = Join-Path $repoRoot $service.Dockerfile
  $context = Join-Path $repoRoot $service.Context
  $image = "${repository}:${resolvedTag}"

  Write-Host "Build $name -> $image"
  $buildArguments = @("build", "-f", $dockerfile, "-t", $image)
  if ($name -eq "db-migrator") {
    $buildArguments += "--no-cache"
  }
  $buildArguments += $context

  Invoke-Checked -ErrorMessage "Docker build failed for $name." -Command {
    & docker @buildArguments
  }

  if ($name -eq "db-migrator") {
    Write-Host "Verify db-migrator image contents."
    $verifyMigratorCommand = "grep -q 'auth_db' /app/migrate.sh && grep -q 'tenant_db' /app/migrate.sh && grep -q 'assert_target_database' /app/migrate.sh"
    Invoke-Checked -ErrorMessage "db-migrator image does not contain the expected migration targets." -Command {
      & docker run --rm --entrypoint sh $image -c $verifyMigratorCommand
    }
  }

  Write-Host "Push $name -> $image"
  Invoke-Checked -ErrorMessage "Docker push failed for $name." -Command {
    & docker push $image
  }

  $imageTags[$name] = $resolvedTag
}

$imageTagsFile = Join-Path $tfDir "image-tags.auto.tfvars.json"
@{ image_tags = $imageTags } | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $imageTagsFile -Encoding ascii
Write-Host "Wrote Terraform image tags to $imageTagsFile."
Write-Host "Resolved AWS image tag: $resolvedTag"
