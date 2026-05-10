param(
  [string]$TerraformDir = "infra/terraform/envs/dev",
  [string]$BootstrapDir = "infra/terraform/bootstrap",
  [string]$Region = $(if ($env:AWS_REGION) { $env:AWS_REGION } else { "us-east-1" })
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

. (Join-Path $PSScriptRoot "aws-deploy-common.ps1")

$repoRoot = Get-RepoRoot -ScriptRoot $PSScriptRoot
$tfDir = Resolve-TerraformDir -ScriptRoot $PSScriptRoot -TerraformDir $TerraformDir
$bootstrapTfDir = Resolve-TerraformDir -ScriptRoot $PSScriptRoot -TerraformDir $BootstrapDir

function Write-Step {
  param([Parameter(Mandatory = $true)][string]$Message)
  Write-Host ""
  Write-Host "==> $Message"
}

function Remove-LegacyTfvarsSettings {
  param([Parameter(Mandatory = $true)][string]$Path)

  if (-not (Test-Path -LiteralPath $Path)) {
    return
  }

  $content = Get-Content -LiteralPath $Path -Raw
  $normalized = $content -replace "(?m)^\s*ecr_force_delete\s*=.*\r?\n?", ""
  if ($normalized -ne $content) {
    Set-Content -LiteralPath $Path -Value $normalized -Encoding ascii
    Write-Host "Removed legacy tfvars setting from $Path."
  }
}

function Invoke-TerraformDestroy {
  param(
    [Parameter(Mandatory = $true)][string]$Directory,
    [Parameter(Mandatory = $true)][string]$Label,
    [switch]$DisableLock
  )

  Write-Host "Destroy Terraform stack -> $Label"
  Push-Location -LiteralPath $Directory
  try {
    $arguments = @("destroy", "-auto-approve", "-compact-warnings")
    if ($DisableLock) {
      $arguments += "-lock=false"
    }

    $output = @(& terraform @arguments 2>&1)
    $output | ForEach-Object { Write-Host $_ }
    if ($LASTEXITCODE -ne 0) {
      $details = ($output | Out-String).Trim()
      if ([string]::IsNullOrWhiteSpace($details)) {
        $details = "Terraform destroy failed for $Label."
      }
      throw $details
    }
  }
  finally {
    Pop-Location
  }
}

function Get-TerraformLockId {
  param([Parameter(Mandatory = $true)][string]$Message)

  $match = [regex]::Match($Message, "(?m)^\s*ID:\s*([0-9a-fA-F-]+)\s*$")
  if (-not $match.Success) {
    return $null
  }

  return $match.Groups[1].Value
}

function Invoke-TerraformForceUnlock {
  param(
    [Parameter(Mandatory = $true)][string]$Directory,
    [Parameter(Mandatory = $true)][string]$LockId
  )

  Write-Host "Force unlock Terraform state -> $LockId"
  Push-Location -LiteralPath $Directory
  try {
    $output = @(& terraform force-unlock -force $LockId 2>&1)
    $output | ForEach-Object { Write-Host $_ }
    if ($LASTEXITCODE -ne 0) {
      Write-Host "Terraform force-unlock failed. The destroy will retry with -lock=false."
    }
  }
  finally {
    Pop-Location
  }
}

function Invoke-DevDestroyWithRecovery {
  Write-Host "Pre-clean AWS dev resources before Terraform destroy."
  & (Join-Path $PSScriptRoot "cleanup-aws-dev.ps1") -Region $Region

  try {
    Invoke-TerraformDestroy -Directory $tfDir -Label "dev"
    return
  }
  catch {
    $message = $_.Exception.Message
    $lockId = Get-TerraformLockId -Message $message
    if (-not [string]::IsNullOrWhiteSpace($lockId)) {
      Invoke-TerraformForceUnlock -Directory $tfDir -LockId $lockId
      try {
        Invoke-TerraformDestroy -Directory $tfDir -Label "dev (after unlock)"
        return
      }
      catch {
        Write-Host "Terraform destroy still failed after unlock. Retrying once with -lock=false."
        & (Join-Path $PSScriptRoot "cleanup-aws-dev.ps1") -Region $Region
        Invoke-TerraformDestroy -Directory $tfDir -Label "dev (lock bypass)" -DisableLock
        return
      }
    }

    Write-Host "Terraform destroy for dev failed. Running AWS cleanup and retrying once."
    & (Join-Path $PSScriptRoot "cleanup-aws-dev.ps1") -Region $Region
    Invoke-TerraformDestroy -Directory $tfDir -Label "dev (retry)"
  }
}

Require-Command "terraform"
Require-Command "aws"

Write-Step "Prepare Terraform files"
$tfvarsPath = Join-Path $tfDir "terraform.tfvars"
$bootstrapTfvarsPath = Join-Path $bootstrapTfDir "terraform.tfvars"
Remove-LegacyTfvarsSettings -Path $tfvarsPath
Remove-LegacyTfvarsSettings -Path $bootstrapTfvarsPath

Write-Step "Destroy AWS dev environment"
Invoke-DevDestroyWithRecovery

Write-Step "Destroy Terraform bootstrap"
Invoke-TerraformDestroy -Directory $bootstrapTfDir -Label "bootstrap"

Write-Host ""
Write-Host "AWS dev environment and bootstrap were destroyed."
