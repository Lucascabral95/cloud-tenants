Set-StrictMode -Version Latest

function Require-Command {
  param([Parameter(Mandatory = $true)][string]$Name)

  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "$Name is required but was not found on PATH."
  }
}

function Get-RepoRoot {
  param([Parameter(Mandatory = $true)][string]$ScriptRoot)

  return (Resolve-Path (Join-Path $ScriptRoot "..\..")).Path
}

function Resolve-TerraformDir {
  param(
    [Parameter(Mandatory = $true)][string]$ScriptRoot,
    [Parameter(Mandatory = $true)][string]$TerraformDir
  )

  if ([System.IO.Path]::IsPathRooted($TerraformDir)) {
    return (Resolve-Path -LiteralPath $TerraformDir).Path
  }

  $repoRoot = Get-RepoRoot -ScriptRoot $ScriptRoot
  return (Resolve-Path -LiteralPath (Join-Path $repoRoot $TerraformDir)).Path
}

function Invoke-Checked {
  param(
    [Parameter(Mandatory = $true)][scriptblock]$Command,
    [Parameter(Mandatory = $true)][string]$ErrorMessage
  )

  & $Command
  if ($LASTEXITCODE -ne 0) {
    throw $ErrorMessage
  }
}

function Invoke-InDirectory {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [Parameter(Mandatory = $true)][scriptblock]$Script
  )

  Push-Location -LiteralPath $Path
  try {
    & $Script
  }
  finally {
    Pop-Location
  }
}

function Get-TerraformCommandPath {
  Require-Command "terraform"
  return (Get-Command terraform -ErrorAction Stop).Source
}

function Invoke-TerraformCli {
  param(
    [Parameter(Mandatory = $true)][string]$TerraformDir,
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [switch]$IgnoreErrors,
    [int]$TimeoutSeconds = 300
  )

  if (-not (Test-Path -LiteralPath $TerraformDir)) {
    throw "Terraform directory not found: $TerraformDir"
  }

  $startInfo = New-Object System.Diagnostics.ProcessStartInfo
  $startInfo.FileName = Get-TerraformCommandPath
  $startInfo.WorkingDirectory = $TerraformDir
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  $startInfo.UseShellExecute = $false
  $startInfo.CreateNoWindow = $true

  $quotedArguments = $Arguments | ForEach-Object {
    if ($_ -match '[\s"]') {
      '"' + ($_ -replace '"', '\"') + '"'
    }
    else {
      $_
    }
  }
  $startInfo.Arguments = [string]::Join(' ', $quotedArguments)

  $process = New-Object System.Diagnostics.Process
  $process.StartInfo = $startInfo
  $null = $process.Start()
  $stdoutTask = $process.StandardOutput.ReadToEndAsync()
  $stderrTask = $process.StandardError.ReadToEndAsync()

  if (-not $process.WaitForExit($TimeoutSeconds * 1000)) {
    try {
      $process.Kill()
    }
    catch {
      $null = $_
    }

    $command = "terraform $($Arguments -join ' ')"
    throw "Terraform command exceeded the script timeout after ${TimeoutSeconds}s: $command. AWS may still be creating or deleting resources; rerun the deploy command after checking the AWS console or Terraform state."
  }

  $stdout = $stdoutTask.Result
  $stderr = $stderrTask.Result

  if ($process.ExitCode -ne 0) {
    if ($IgnoreErrors) {
      return $null
    }

    $message = ($stderr, $stdout | Where-Object { -not [string]::IsNullOrWhiteSpace($_) }) -join [Environment]::NewLine
    throw $message.Trim()
  }

  return $stdout
}

function Get-TerraformOutputs {
  param([Parameter(Mandatory = $true)][string]$TerraformDir)

  $outputsJson = Invoke-TerraformCli -TerraformDir $TerraformDir -Arguments @("output", "-json")
  if ([string]::IsNullOrWhiteSpace($outputsJson)) {
    throw "Could not read Terraform outputs from $TerraformDir."
  }

  return $outputsJson | ConvertFrom-Json
}

function Get-TerraformJsonOutput {
  param(
    [Parameter(Mandatory = $true)][string]$TerraformDir,
    [Parameter(Mandatory = $true)][string]$Name
  )

  $outputJson = Invoke-TerraformCli -TerraformDir $TerraformDir -Arguments @("output", "-json", $Name)
  if ([string]::IsNullOrWhiteSpace($outputJson)) {
    throw "Could not read Terraform JSON output '$Name' from $TerraformDir."
  }

  return $outputJson | ConvertFrom-Json
}

function Get-TerraformRawOutput {
  param(
    [Parameter(Mandatory = $true)][string]$TerraformDir,
    [Parameter(Mandatory = $true)][string]$Name
  )

  $value = Invoke-TerraformCli -TerraformDir $TerraformDir -Arguments @("output", "-raw", $Name)
  if ([string]::IsNullOrWhiteSpace($value)) {
    throw "Could not read Terraform output '$Name' from $TerraformDir."
  }

  return $value.Trim()
}

function Get-TerraformRawOutputOrNull {
  param(
    [Parameter(Mandatory = $true)][string]$TerraformDir,
    [Parameter(Mandatory = $true)][string]$Name
  )

  $value = Invoke-TerraformCli -TerraformDir $TerraformDir -Arguments @("output", "-raw", $Name) -IgnoreErrors
  if ([string]::IsNullOrWhiteSpace($value)) {
    return $null
  }

  return $value.Trim()
}

function Test-TerraformStateAddress {
  param(
    [Parameter(Mandatory = $true)][string]$TerraformDir,
    [Parameter(Mandatory = $true)][string]$Address
  )

  if (-not (Test-Path -LiteralPath $TerraformDir)) {
    throw "Terraform directory not found: $TerraformDir"
  }

  $stateListOutput = Invoke-TerraformCli -TerraformDir $TerraformDir -Arguments @("state", "list") -IgnoreErrors -TimeoutSeconds 60
  if ([string]::IsNullOrWhiteSpace($stateListOutput)) {
    return $false
  }

  $stateAddresses = @(
    $stateListOutput -split "(`r`n|`n|`r)" |
      ForEach-Object { $_.Trim() } |
      Where-Object { -not [string]::IsNullOrWhiteSpace($_) }
  )

  return $stateAddresses -contains $Address
}

function Import-TerraformStateIfNeeded {
  param(
    [Parameter(Mandatory = $true)][string]$TerraformDir,
    [Parameter(Mandatory = $true)][string]$Address,
    [Parameter(Mandatory = $true)][string]$Id
  )

  Write-Host "Check Terraform state -> $Address"
  if (Test-TerraformStateAddress -TerraformDir $TerraformDir -Address $Address) {
    Write-Host "Already managed -> $Address"
    return
  }

  Write-Host "Import Terraform state -> $Address"
  try {
    Invoke-TerraformCli -TerraformDir $TerraformDir -Arguments @("import", $Address, $Id) | Out-Null
  }
  catch {
    if ($_.Exception.Message -like "*Resource already managed by Terraform*") {
      Write-Host "Already managed -> $Address"
      return
    }

    throw
  }
}

function Get-DeployImageTag {
  param(
    [Parameter(Mandatory = $true)][string]$RepoRoot,
    [string]$ExplicitTag
  )

  if (-not [string]::IsNullOrWhiteSpace($ExplicitTag)) {
    return $ExplicitTag.Trim()
  }

  $timestamp = Get-Date -Format "yyyyMMddHHmmss"
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    return "manual-$timestamp"
  }

  Push-Location -LiteralPath $RepoRoot
  try {
    $sha = (& git rev-parse --short=12 HEAD 2>$null)
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($sha)) {
      return "manual-$timestamp"
    }

    $dirty = (& git status --porcelain 2>$null)
    if ($LASTEXITCODE -ne 0) {
      return $sha.Trim()
    }

    if ([string]::IsNullOrWhiteSpace($dirty)) {
      return $sha.Trim()
    }

    return "$($sha.Trim())-dirty-$timestamp"
  }
  finally {
    Pop-Location
  }
}

function Get-AwsCommandPath {
  Require-Command "aws"
  return (Get-Command aws -ErrorAction Stop).Source
}

function Invoke-AwsCli {
  param(
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [string]$Region = "us-east-1",
    [ValidateSet("text", "json", "none")][string]$OutputFormat = "text",
    [switch]$IgnoreErrors,
    [int]$TimeoutSeconds = 120
  )

  $startInfo = New-Object System.Diagnostics.ProcessStartInfo
  $startInfo.FileName = Get-AwsCommandPath
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true
  $startInfo.UseShellExecute = $false
  $startInfo.CreateNoWindow = $true

  $allArguments = @($Arguments)
  if (-not [string]::IsNullOrWhiteSpace($Region)) {
    $allArguments += @("--region", $Region)
  }

  if ($OutputFormat -ne "none") {
    $allArguments += @("--output", $OutputFormat)
  }

  $quotedArguments = $allArguments | ForEach-Object {
    if ($_ -match '[\s"]') {
      '"' + ($_ -replace '"', '\"') + '"'
    }
    else {
      $_
    }
  }
  $startInfo.Arguments = [string]::Join(' ', $quotedArguments)

  $process = New-Object System.Diagnostics.Process
  $process.StartInfo = $startInfo
  $null = $process.Start()
  $stdoutTask = $process.StandardOutput.ReadToEndAsync()
  $stderrTask = $process.StandardError.ReadToEndAsync()

  if (-not $process.WaitForExit($TimeoutSeconds * 1000)) {
    try {
      $process.Kill()
    }
    catch {
      $null = $_
    }

    $command = "aws $($Arguments -join ' ')"
    throw "AWS CLI command timed out after ${TimeoutSeconds}s: $command"
  }

  $stdout = $stdoutTask.Result
  $stderr = $stderrTask.Result

  if ($process.ExitCode -ne 0) {
    if ($IgnoreErrors) {
      return $null
    }

    $message = ($stderr, $stdout | Where-Object { -not [string]::IsNullOrWhiteSpace($_) }) -join [Environment]::NewLine
    throw $message.Trim()
  }

  return $stdout
}

function Get-AwsText {
  param(
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [string]$Region = "us-east-1"
  )

  $output = Invoke-AwsCli -Arguments $Arguments -Region $Region -OutputFormat "text" -IgnoreErrors
  if (-not $output) {
    return $null
  }

  $value = $output.Trim()
  if ([string]::IsNullOrWhiteSpace($value) -or $value -eq "None" -or $value -eq "null") {
    return $null
  }

  return $value
}
