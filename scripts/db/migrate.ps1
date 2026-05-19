param(
  [ValidateSet("all", "auth", "tenant", "billing", "usage", "project", "audit", "saga", "notification")]
  [string] $Service = "all"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$composeFile = Join-Path $repoRoot "deploy/compose/docker-compose.yml"
$postgresUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "cloudtenants" }
$postgresPassword = if ($env:POSTGRES_PASSWORD) { $env:POSTGRES_PASSWORD } else { "cloudtenants" }

$services = @(
  @{ Name = "auth"; Database = "auth_db"; MigrationsPath = Join-Path $repoRoot "apps/auth-service/migrations" },
  @{ Name = "tenant"; Database = "tenant_db"; MigrationsPath = Join-Path $repoRoot "apps/tenant-service/migrations" },
  @{ Name = "billing"; Database = "billing_db"; MigrationsPath = Join-Path $repoRoot "apps/billing-service/migrations" },
  @{ Name = "usage"; Database = "usage_db"; MigrationsPath = Join-Path $repoRoot "apps/usage-service/migrations" },
  @{ Name = "project"; Database = "project_db"; MigrationsPath = Join-Path $repoRoot "apps/project-service/migrations" },
  @{ Name = "audit"; Database = "audit_db"; MigrationsPath = Join-Path $repoRoot "apps/audit-service/migrations" },
  @{ Name = "saga"; Database = "orchestrator_db"; MigrationsPath = Join-Path $repoRoot "apps/saga-orchestrator/migrations" },
  @{ Name = "notification"; Database = "notification_db"; MigrationsPath = Join-Path $repoRoot "apps/notification-service/migrations" }
)

$knownChecksumAliases = @{
  "auth_db|000006_onboarding_compensation.sql" = @(
    "f09a5484c9bf3055f5a96257bed33e275e27ee3739ef36af5e8239347303b50a"
  )
  "orchestrator_db|000004_resilience_runtime.sql" = @(
    "df24afe2e5382fb25e090b2b001ee422bd0ff94a51713ad945ccb10b584891e1"
  )
  "billing_db|000006_stripe_billing.sql" = @(
    "14678dea86b49281420b40a66e78834e39ad128ca2dab7aad113a0cb8ad60bd3"
  )
}

if ($Service -ne "all") {
  $services = @($services | Where-Object { $_.Name -eq $Service })
}

function Format-ProcessArgument {
  param(
    [Parameter(Mandatory = $true)]
    [string] $Value
  )

  if ($Value -notmatch '[\s"]') {
    return $Value
  }

  return '"' + ($Value -replace '"', '\"') + '"'
}

function Normalize-ProcessText {
  param(
    [AllowNull()]
    [string] $Text
  )

  if ($null -eq $Text) {
    return ""
  }

  return ($Text -replace '(\r?\n)+$', '')
}

function Invoke-DockerCompose {
  param(
    [Parameter(Mandatory = $true)]
    [string[]] $Arguments,
    [string] $StandardInput
  )

  $startInfo = New-Object System.Diagnostics.ProcessStartInfo
  $startInfo.FileName = "docker"
  $startInfo.Arguments = ($Arguments | ForEach-Object { Format-ProcessArgument -Value $_ }) -join " "
  $startInfo.WorkingDirectory = $repoRoot
  $startInfo.UseShellExecute = $false
  $startInfo.RedirectStandardInput = $true
  $startInfo.RedirectStandardOutput = $true
  $startInfo.RedirectStandardError = $true

  $process = New-Object System.Diagnostics.Process
  $process.StartInfo = $startInfo

  [void] $process.Start()

  if ($PSBoundParameters.ContainsKey("StandardInput")) {
    $process.StandardInput.Write($StandardInput)
  }

  $process.StandardInput.Close()

  $standardOutput = $process.StandardOutput.ReadToEnd()
  $standardError = $process.StandardError.ReadToEnd()

  $process.WaitForExit()

  $normalizedOutput = Normalize-ProcessText -Text $standardOutput
  $normalizedError = Normalize-ProcessText -Text $standardError
  $combinedOutput = @($normalizedOutput, $normalizedError) | Where-Object { $_ }

  return [PSCustomObject]@{
    ExitCode = $process.ExitCode
    StdOut = $normalizedOutput
    StdErr = $normalizedError
    Output = ($combinedOutput -join "`n").Trim()
  }
}

function Invoke-PsqlCommand {
  param(
    [Parameter(Mandatory = $true)]
    [string] $Database,
    [Parameter(Mandatory = $true)]
    [string] $Sql
  )

  $result = Invoke-DockerCompose -Arguments @(
    "compose",
    "-f",
    $composeFile,
    "exec",
    "-T",
    "-e",
    "PGPASSWORD=$postgresPassword",
    "postgres",
    "psql",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    $postgresUser,
    "-d",
    $Database,
    "-tAc",
    $Sql
  )

  Assert-DatabaseRuntimeReady -Output $result.Output

  if ($result.ExitCode -ne 0) {
    throw "psql command failed for database '$Database'.`n$($result.Output)"
  }

  return $result.StdOut.Trim()
}

function Invoke-PsqlFile {
  param(
    [Parameter(Mandatory = $true)]
    [string] $Database,
    [Parameter(Mandatory = $true)]
    [string] $FilePath
  )

  $sql = Get-Content -Raw -LiteralPath $FilePath
  $result = Invoke-DockerCompose -Arguments @(
    "compose",
    "-f",
    $composeFile,
    "exec",
    "-T",
    "-e",
    "PGPASSWORD=$postgresPassword",
    "postgres",
    "psql",
    "-v",
    "ON_ERROR_STOP=1",
    "-U",
    $postgresUser,
    "-d",
    $Database
  ) -StandardInput $sql

  Assert-DatabaseRuntimeReady -Output $result.Output

  if ($result.ExitCode -ne 0) {
    throw "psql file execution failed for '$FilePath' on database '$Database'.`n$($result.Output)"
  }
}

function Wait-PostgresReady {
  param(
    [Parameter(Mandatory = $true)]
    [string] $Database,
    [int] $MaxAttempts = 60,
    [int] $DelaySeconds = 2
  )

  for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
    $result = Invoke-DockerCompose -Arguments @(
      "compose",
      "-f",
      $composeFile,
      "exec",
      "-T",
      "-e",
      "PGPASSWORD=$postgresPassword",
      "postgres",
      "psql",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      $postgresUser,
      "-d",
      $Database,
      "-tAc",
      "SELECT 1;"
    )

    if ($result.ExitCode -eq 0) {
      Write-Host "Postgres database '$Database' is ready for migrations."
      return
    }

    Assert-DatabaseRuntimeReady -Output $result.Output
    Start-Sleep -Seconds $DelaySeconds
  }

  throw "Timed out waiting for Postgres to become ready before running migrations."
}

function Assert-DatabaseRuntimeReady {
  param(
    [AllowNull()]
    [string] $Output
  )

  if ([string]::IsNullOrWhiteSpace($Output)) {
    return
  }

  if ($Output -match 'service "postgres" is not running') {
    throw "Postgres service is not running in Docker Compose. Start infrastructure first with 'make infra-up' or bring up the full stack with 'make dev-up'."
  }

  if ($Output -match 'docker client must be run with elevated privileges to connect' -or $Output -match 'open //\./pipe/docker_engine') {
    throw "Docker is not reachable from this shell. Start Docker Desktop and run the command from a shell with permission to access the Docker daemon."
  }
}

if (@($services).Count -gt 0) {
  Wait-PostgresReady -Database $services[0].Database
}

function Ensure-MigrationsTable {
  param(
    [Parameter(Mandatory = $true)]
    [string] $Database
  )

  $sql = @"
CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
"@

  [void] (Invoke-PsqlCommand -Database $Database -Sql $sql)
}

function Get-KnownChecksumAliases {
  param(
    [Parameter(Mandatory = $true)]
    [string] $Database,
    [Parameter(Mandatory = $true)]
    [string] $Version
  )

  $key = "$Database|$Version"
  if ($knownChecksumAliases.ContainsKey($key)) {
    return @($knownChecksumAliases[$key])
  }

  return @()
}

function Update-MigrationChecksum {
  param(
    [Parameter(Mandatory = $true)]
    [string] $Database,
    [Parameter(Mandatory = $true)]
    [string] $Version,
    [Parameter(Mandatory = $true)]
    [string] $Checksum
  )

  [void] (Invoke-PsqlCommand -Database $Database -Sql "UPDATE schema_migrations SET checksum = '$Checksum' WHERE version = '$Version';")
}

function Test-ReconcilableChecksumMismatch {
  param(
    [Parameter(Mandatory = $true)]
    [string] $Database,
    [Parameter(Mandatory = $true)]
    [string] $Version
  )

  $reconcilableMigrations = @(
    "billing_db|000006_stripe_billing.sql",
    "billing_db|000007_paid_plan_limits.sql",
    "usage_db|000006_paid_plan_limits.sql"
  )

  return $reconcilableMigrations -contains "$Database|$Version"
}

foreach ($serviceConfig in $services) {
  $migrationsPath = $serviceConfig.MigrationsPath
  if (-not (Test-Path -LiteralPath $migrationsPath)) {
    Write-Host "Skipping $($serviceConfig.Name): migrations path not found."
    continue
  }

  $migrationFiles = Get-ChildItem -LiteralPath $migrationsPath -File | Sort-Object Name
  if ($migrationFiles.Count -eq 0) {
    Write-Host "Skipping $($serviceConfig.Name): no migration files."
    continue
  }

  Write-Host "Migrating $($serviceConfig.Name) -> $($serviceConfig.Database)"
  Ensure-MigrationsTable -Database $serviceConfig.Database

  foreach ($migrationFile in $migrationFiles) {
    $version = $migrationFile.Name
    $checksum = (Get-FileHash -LiteralPath $migrationFile.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $currentChecksum = Invoke-PsqlCommand -Database $serviceConfig.Database -Sql "SELECT checksum FROM schema_migrations WHERE version = '$version';"

    if ($currentChecksum) {
      if ($currentChecksum -ne $checksum) {
        if (Test-ReconcilableChecksumMismatch -Database $serviceConfig.Database -Version $version) {
          Write-Host "  - $version already applied with a legacy checksum; reconciling idempotent migration"
          Invoke-PsqlFile -Database $serviceConfig.Database -FilePath $migrationFile.FullName
          Update-MigrationChecksum -Database $serviceConfig.Database -Version $version -Checksum $checksum
          continue
        }

        $knownChecksums = Get-KnownChecksumAliases -Database $serviceConfig.Database -Version $version
        if ($knownChecksums -contains $currentChecksum.ToLowerInvariant()) {
          Write-Host "  - $version already applied with a known legacy checksum; updating stored checksum"
          Update-MigrationChecksum -Database $serviceConfig.Database -Version $version -Checksum $checksum
          continue
        }

        throw "Migration '$version' was already applied with a different checksum in database '$($serviceConfig.Database)'."
      }

      Write-Host "  - $version already applied"
      continue
    }

    Write-Host "  - applying $version"
    Invoke-PsqlFile -Database $serviceConfig.Database -FilePath $migrationFile.FullName
    [void] (Invoke-PsqlCommand -Database $serviceConfig.Database -Sql "INSERT INTO schema_migrations (version, checksum) VALUES ('$version', '$checksum');")
  }
}

Write-Host "Database migrations completed."
