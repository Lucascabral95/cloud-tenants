param(
  [string]$TerraformDir = "infra/terraform/envs/dev",
  [string]$Region = $(if ($env:AWS_REGION) { $env:AWS_REGION } else { "us-east-1" })
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

. (Join-Path $PSScriptRoot "aws-deploy-common.ps1")

$tfDir = Resolve-TerraformDir -ScriptRoot $PSScriptRoot -TerraformDir $TerraformDir

Require-Command "terraform"
Require-Command "aws"

$cluster = Get-TerraformRawOutput -TerraformDir $tfDir -Name "ecs_cluster_name"

$services = @(
  "web",
  "gateway",
  "auth-service",
  "tenant-service",
  "billing-service",
  "usage-service",
  "project-service",
  "audit-service",
  "saga-orchestrator"
)

function Get-EcsService {
  param([Parameter(Mandatory = $true)][string]$Service)

  $json = Invoke-AwsCli `
    -Region $Region `
    -OutputFormat "json" `
    -Arguments @("ecs", "describe-services", "--cluster", $cluster, "--services", $Service) `
    -TimeoutSeconds 60

  $response = $json | ConvertFrom-Json
  if (@($response.failures).Count -gt 0) {
    $failure = @($response.failures)[0]
    throw "Could not describe ECS service $Service. $($failure.reason)"
  }

  $serviceInfo = @($response.services)[0]
  if (-not $serviceInfo) {
    throw "ECS service $Service was not found in cluster $cluster."
  }

  return $serviceInfo
}

function Format-ServiceEvents {
  param([Parameter(Mandatory = $true)]$ServiceInfo)

  return @($ServiceInfo.events) |
    Select-Object -First 8 |
    ForEach-Object { "  - $($_.createdAt): $($_.message)" }
}

function Wait-EcsServiceStable {
  param([Parameter(Mandatory = $true)][string]$Service)

  $maxAttempts = 60
  $delaySeconds = 10

  for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
    $serviceInfo = Get-EcsService -Service $Service
    $deployments = @($serviceInfo.deployments)
    $primaryDeployment = @($deployments | Where-Object { $_.status -eq "PRIMARY" })[0]
    $rolloutState = if ($primaryDeployment -and $primaryDeployment.PSObject.Properties["rolloutState"]) { $primaryDeployment.rolloutState } else { "UNKNOWN" }

    $isStable = (
      $serviceInfo.status -eq "ACTIVE" -and
      $serviceInfo.runningCount -eq $serviceInfo.desiredCount -and
      $serviceInfo.pendingCount -eq 0 -and
      $deployments.Count -eq 1 -and
      ($rolloutState -eq "COMPLETED" -or $rolloutState -eq "UNKNOWN")
    )

    if ($isStable) {
      Write-Host "ECS service $Service is stable."
      return
    }

    if ($rolloutState -eq "FAILED") {
      $events = Format-ServiceEvents -ServiceInfo $serviceInfo
      throw "ECS service $Service deployment failed.`n$($events -join [Environment]::NewLine)"
    }

    if ($attempt % 6 -eq 0) {
      Write-Host "Waiting for $Service stability: running=$($serviceInfo.runningCount), desired=$($serviceInfo.desiredCount), pending=$($serviceInfo.pendingCount), deployments=$($deployments.Count), rollout=$rolloutState"
    }

    Start-Sleep -Seconds $delaySeconds
  }

  $latest = Get-EcsService -Service $Service
  $latestEvents = Format-ServiceEvents -ServiceInfo $latest
  throw "ECS service $Service did not become stable after $($maxAttempts * $delaySeconds) seconds.`n$($latestEvents -join [Environment]::NewLine)"
}

foreach ($service in $services) {
  Write-Host "Force ECS deployment for $service..."
  Invoke-AwsCli `
    -Region $Region `
    -OutputFormat "none" `
    -Arguments @("ecs", "update-service", "--cluster", $cluster, "--service", $service, "--force-new-deployment") `
    -TimeoutSeconds 60 | Out-Null
}

foreach ($service in $services) {
  Wait-EcsServiceStable -Service $service
}

Write-Host "ECS services are stable."
