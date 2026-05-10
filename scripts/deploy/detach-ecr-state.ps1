param(
  [string]$TerraformDir = "infra/terraform/envs/dev"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

. (Join-Path $PSScriptRoot "aws-deploy-common.ps1")

$tfDir = Resolve-TerraformDir -ScriptRoot $PSScriptRoot -TerraformDir $TerraformDir

Require-Command "terraform"

$stateOutput = Invoke-TerraformCli `
  -TerraformDir $tfDir `
  -Arguments @("state", "list") `
  -IgnoreErrors `
  -TimeoutSeconds 60

if ([string]::IsNullOrWhiteSpace($stateOutput)) {
  Write-Host "No Terraform state entries found."
  exit 0
}

$addresses = @(
  $stateOutput -split "(`r`n|`n|`r)" |
    ForEach-Object { $_.Trim() } |
    Where-Object { $_ -like "module.ecr.*" }
)

if ($addresses.Count -eq 0) {
  Write-Host "No ECR resources found in Terraform state."
  exit 0
}

foreach ($address in $addresses) {
  Write-Host "Detach Terraform state -> $address"
  Invoke-TerraformCli `
    -TerraformDir $tfDir `
    -Arguments @("state", "rm", $address) `
    -TimeoutSeconds 60 | Out-Null
}
