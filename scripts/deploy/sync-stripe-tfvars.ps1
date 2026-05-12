param(
  [string] $EnvFile = ".env",
  [string] $TerraformVarsFile = "infra/terraform/envs/dev/terraform.tfvars"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$envPath = Resolve-Path -LiteralPath $EnvFile
$tfvarsPath = Resolve-Path -LiteralPath $TerraformVarsFile

$mapping = [ordered]@{
  STRIPE_SECRET_KEY          = "stripe_secret_key"
  STRIPE_WEBHOOK_SECRET      = "stripe_webhook_secret"
  STRIPE_PRO_PRICE_ID        = "stripe_pro_price_id"
  STRIPE_ENTERPRISE_PRICE_ID = "stripe_enterprise_price_id"
}

$dynamicUrlVars = @(
  "stripe_success_url",
  "stripe_cancel_url",
  "stripe_portal_return_url"
)

$requiredEnvNames = @(
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_PRO_PRICE_ID",
  "STRIPE_ENTERPRISE_PRICE_ID"
)

$terraformValues = [ordered]@{
  stripe_success_url        = ""
  stripe_cancel_url         = ""
  stripe_portal_return_url  = ""
}

$envValues = @{}
foreach ($line in Get-Content -LiteralPath $envPath) {
  if ($line -notmatch '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
    continue
  }

  $name = $Matches[1]
  $value = $Matches[2].Trim()
  if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) {
    $value = $value.Substring(1, $value.Length - 2)
  }

  $envValues[$name] = $value
}

$missing = @()
foreach ($envName in $requiredEnvNames) {
  if (-not $envValues.ContainsKey($envName) -or [string]::IsNullOrWhiteSpace($envValues[$envName])) {
    $missing += $envName
  }
}

if ($missing.Count -gt 0) {
  throw "Missing required Stripe values in ${EnvFile}: $($missing -join ', ')"
}

$content = Get-Content -LiteralPath $tfvarsPath -Raw
foreach ($envName in $mapping.Keys) {
  $terraformValues[$mapping[$envName]] = $envValues[$envName]
}

$content = Get-Content -LiteralPath $tfvarsPath -Raw
foreach ($tfName in $terraformValues.Keys) {
  $escapedValue = $terraformValues[$tfName] -replace '\\', '\\' -replace '"', '\"'
  $line = "$tfName = `"$escapedValue`""
  $pattern = "(?m)^\s*#?\s*$([regex]::Escape($tfName))\s*=.*$"

  if ($content -match $pattern) {
    $content = [regex]::Replace($content, $pattern, $line, 1)
  } else {
    $content = $content.TrimEnd() + [Environment]::NewLine + [Environment]::NewLine + $line + [Environment]::NewLine
  }
}

Set-Content -LiteralPath $tfvarsPath -Value $content -Encoding ascii
Write-Host "Synced Stripe Terraform secrets from $EnvFile to $TerraformVarsFile."
Write-Host "Stripe redirect URLs are left blank so Terraform derives them from the ALB public URL."
