param(
  [switch] $Strict,
  [switch] $Json
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$composeFile = Join-Path $repoRoot "deploy/compose/docker-compose.yml"
$postgresUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "cloudtenants" }
$postgresPassword = if ($env:POSTGRES_PASSWORD) { $env:POSTGRES_PASSWORD } else { "cloudtenants" }

$checks = New-Object System.Collections.Generic.List[object]

$expectedContainers = @(
  @{ Name = "cloudtenants-postgres"; Service = "postgres"; Port = 5432; Required = $true },
  @{ Name = "cloudtenants-redis"; Service = "redis"; Port = 6379; Required = $true },
  @{ Name = "cloudtenants-rabbitmq"; Service = "rabbitmq"; Port = 5672; Required = $true },
  @{ Name = "cloudtenants-gateway"; Service = "gateway"; Port = 8080; Required = $false },
  @{ Name = "cloudtenants-web"; Service = "web"; Port = 3000; Required = $false },
  @{ Name = "cloudtenants-auth-service"; Service = "auth-service"; Port = 3002; Required = $false },
  @{ Name = "cloudtenants-billing-service"; Service = "billing-service"; Port = 3003; Required = $false },
  @{ Name = "cloudtenants-saga-orchestrator"; Service = "saga-orchestrator"; Port = 3004; Required = $false },
  @{ Name = "cloudtenants-tenant-service"; Service = "tenant-service"; Port = 8082; Required = $false },
  @{ Name = "cloudtenants-usage-service"; Service = "usage-service"; Port = 8083; Required = $false },
  @{ Name = "cloudtenants-project-service"; Service = "project-service"; Port = 8084; Required = $false }
)

$databases = @(
  "auth_db",
  "tenant_db",
  "billing_db",
  "usage_db",
  "project_db",
  "audit_db",
  "orchestrator_db",
  "notification_db"
)

function Add-Check {
  param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("PASS", "WARN", "FAIL")]
    [string] $Status,
    [Parameter(Mandatory = $true)]
    [string] $Check,
    [Parameter(Mandatory = $true)]
    [string] $Details,
    [string] $Action = ""
  )

  if ($Details.Length -gt 320) {
    $Details = $Details.Substring(0, 317) + "..."
  }

  $checks.Add([PSCustomObject]@{
    status = $Status
    check = $Check
    details = $Details
    action = $Action
  }) | Out-Null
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

function Invoke-Process {
  param(
    [Parameter(Mandatory = $true)]
    [string] $FileName,
    [Parameter(Mandatory = $true)]
    [string[]] $Arguments
  )

  $candidateCommands = @($FileName)
  if ($FileName -notmatch '\.(exe|cmd|bat|ps1)$') {
    $candidateCommands += @("$FileName.exe", "$FileName.cmd", "$FileName.bat")
  }

  $lastError = ""
  foreach ($candidateCommand in $candidateCommands) {
    $resolvedCommand = Get-Command $candidateCommand -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($resolvedCommand -and $resolvedCommand.CommandType -eq "Application") {
      $candidateCommand = $resolvedCommand.Source
    } elseif ($resolvedCommand -and $resolvedCommand.CommandType -ne "Application") {
      continue
    }

    $startInfo = New-Object System.Diagnostics.ProcessStartInfo
    $startInfo.FileName = $candidateCommand
    $startInfo.Arguments = ($Arguments | ForEach-Object { Format-ProcessArgument -Value $_ }) -join " "
    $startInfo.UseShellExecute = $false
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true

    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $startInfo

    try {
      [void] $process.Start()
      $stdout = $process.StandardOutput.ReadToEnd().Trim()
      $stderr = $process.StandardError.ReadToEnd().Trim()
      $process.WaitForExit()

      return [PSCustomObject]@{
        ExitCode = $process.ExitCode
        StdOut = $stdout
        StdErr = $stderr
        Output = (@($stdout, $stderr) | Where-Object { $_ }) -join "`n"
      }
    } catch {
      $lastError = $_.Exception.Message
    }
  }

  return [PSCustomObject]@{
    ExitCode = 127
    StdOut = ""
    StdErr = $lastError
    Output = $lastError
  }
}

function Test-PortOpen {
  param(
    [Parameter(Mandatory = $true)]
    [int] $Port
  )

  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $async = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
    if (-not $async.AsyncWaitHandle.WaitOne(500)) {
      return $false
    }

    $client.EndConnect($async)
    return $true
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

function Invoke-HttpCheck {
  param(
    [Parameter(Mandatory = $true)]
    [string] $Uri
  )

  try {
    $response = Invoke-WebRequest -Uri $Uri -UseBasicParsing -TimeoutSec 3
    return [PSCustomObject]@{ Ok = $true; StatusCode = [int] $response.StatusCode; Error = "" }
  } catch {
    $statusCode = 0
    if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
      $statusCode = [int] $_.Exception.Response.StatusCode
    }

    return [PSCustomObject]@{ Ok = $false; StatusCode = $statusCode; Error = $_.Exception.Message }
  }
}

function Get-ContainerState {
  param(
    [Parameter(Mandatory = $true)]
    [string] $ContainerName
  )

  $result = Invoke-Process -FileName "docker" -Arguments @(
    "inspect",
    "--format",
    "{{.State.Status}}|{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}",
    $ContainerName
  )

  if ($result.ExitCode -ne 0) {
    return [PSCustomObject]@{ Exists = $false; Status = "missing"; Health = "none" }
  }

  $parts = $result.StdOut -split "\|"
  return [PSCustomObject]@{
    Exists = $true
    Status = $parts[0]
    Health = if ($parts.Count -gt 1) { $parts[1] } else { "none" }
  }
}

function Invoke-Psql {
  param(
    [Parameter(Mandatory = $true)]
    [string] $Database,
    [Parameter(Mandatory = $true)]
    [string] $Sql
  )

  return Invoke-Process -FileName "docker" -Arguments @(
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
}

$toolCommands = @(
  @{ Name = "Docker"; Command = "docker"; Args = @("--version") },
  @{ Name = "Docker Compose"; Command = "docker"; Args = @("compose", "version") },
  @{ Name = "Node"; Command = "node"; Args = @("--version") },
  @{ Name = "npm"; Command = "npm"; Args = @("--version") },
  @{ Name = "Go"; Command = "go"; Args = @("version") }
)

foreach ($tool in $toolCommands) {
  $result = Invoke-Process -FileName $tool.Command -Arguments $tool.Args
  if ($result.ExitCode -eq 0) {
    Add-Check -Status "PASS" -Check $tool.Name -Details $result.StdOut
  } else {
    Add-Check -Status "FAIL" -Check $tool.Name -Details "Command is not available." -Action "Install $($tool.Name) and retry."
  }
}

$dockerInfo = Invoke-Process -FileName "docker" -Arguments @("info")
$dockerAvailable = $dockerInfo.ExitCode -eq 0
if ($dockerAvailable) {
  Add-Check -Status "PASS" -Check "Docker daemon" -Details "Docker is reachable."
} else {
  $dockerError = ($dockerInfo.Output -split "`r?`n" | Where-Object { $_ -match "error during connect|docker_engine|Acceso denegado|permission" } | Select-Object -Last 1)
  if (-not $dockerError) {
    $dockerError = $dockerInfo.Output
  }
  Add-Check -Status "FAIL" -Check "Docker daemon" -Details $dockerError -Action "Start Docker Desktop and use a shell with permission to access the Docker daemon."
}

if (Test-Path -LiteralPath $composeFile) {
  $composeConfig = Invoke-Process -FileName "docker" -Arguments @("compose", "-f", $composeFile, "config", "--quiet")
  if ($composeConfig.ExitCode -eq 0) {
    Add-Check -Status "PASS" -Check "Compose config" -Details "deploy/compose/docker-compose.yml is valid."
  } else {
    Add-Check -Status "FAIL" -Check "Compose config" -Details $composeConfig.Output -Action "Fix docker-compose.yml before starting the stack."
  }
} else {
  Add-Check -Status "FAIL" -Check "Compose config" -Details "Compose file not found." -Action "Restore deploy/compose/docker-compose.yml."
}

$envPath = Join-Path $repoRoot ".env"
if (Test-Path -LiteralPath $envPath) {
  Add-Check -Status "PASS" -Check ".env" -Details ".env exists."
} else {
  Add-Check -Status "WARN" -Check ".env" -Details ".env is missing." -Action "Copy .env.example to .env for local development."
}

$containerStateByName = @{}
if ($dockerAvailable) {
  foreach ($container in $expectedContainers) {
    $state = Get-ContainerState -ContainerName $container.Name
    $containerStateByName[$container.Name] = $state

    if (-not $state.Exists) {
      Add-Check -Status "WARN" -Check "Container $($container.Service)" -Details "Container is not created." -Action "Run make dev-up."
      continue
    }

    if ($state.Status -ne "running") {
      Add-Check -Status "WARN" -Check "Container $($container.Service)" -Details "Container state is $($state.Status)." -Action "Run make dev-up."
      continue
    }

    if ($state.Health -eq "unhealthy") {
      Add-Check -Status "FAIL" -Check "Container $($container.Service)" -Details "Container is running but unhealthy." -Action "Inspect logs with make dev-logs."
      continue
    }

    $healthDetails = if ($state.Health -eq "none") { "running" } else { "running, health=$($state.Health)" }
    Add-Check -Status "PASS" -Check "Container $($container.Service)" -Details $healthDetails
  }
}

foreach ($container in $expectedContainers) {
  $isOpen = Test-PortOpen -Port $container.Port
  $state = if ($containerStateByName.ContainsKey($container.Name)) { $containerStateByName[$container.Name] } else { $null }
  $isContainerRunning = $state -and $state.Exists -and $state.Status -eq "running"

  if ($isOpen -and $isContainerRunning) {
    Add-Check -Status "PASS" -Check "Port $($container.Port)" -Details "$($container.Service) is reachable on localhost:$($container.Port)."
  } elseif ($isOpen -and -not $isContainerRunning) {
    Add-Check -Status "WARN" -Check "Port $($container.Port)" -Details "Port is open but $($container.Service) container is not running." -Action "Check for another local process using the port."
  } elseif (-not $isOpen -and $isContainerRunning) {
    Add-Check -Status "WARN" -Check "Port $($container.Port)" -Details "$($container.Service) is running but localhost:$($container.Port) is not reachable." -Action "Check Docker port bindings."
  } elseif ($container.Required) {
    Add-Check -Status "WARN" -Check "Port $($container.Port)" -Details "$($container.Service) is not reachable." -Action "Run make infra-up."
  } else {
    Add-Check -Status "WARN" -Check "Port $($container.Port)" -Details "$($container.Service) is not reachable." -Action "Run make dev-up."
  }
}

$gatewayHealth = Invoke-HttpCheck -Uri "http://localhost:8080/health"
if ($gatewayHealth.Ok) {
  Add-Check -Status "PASS" -Check "Gateway health" -Details "HTTP $($gatewayHealth.StatusCode)."
} elseif ($Strict) {
  Add-Check -Status "FAIL" -Check "Gateway health" -Details $gatewayHealth.Error -Action "Run make dev-refresh-api."
} else {
  Add-Check -Status "WARN" -Check "Gateway health" -Details "Gateway is not reachable." -Action "Run make dev-up or make dev-refresh-api."
}

$webHealth = Invoke-HttpCheck -Uri "http://localhost:3000"
if ($webHealth.Ok) {
  Add-Check -Status "PASS" -Check "Web health" -Details "HTTP $($webHealth.StatusCode)."
} elseif ($Strict) {
  Add-Check -Status "FAIL" -Check "Web health" -Details $webHealth.Error -Action "Run make dev-recreate-web."
} else {
  Add-Check -Status "WARN" -Check "Web health" -Details "Web is not reachable." -Action "Run make dev-up or make dev-recreate-web."
}

$postgresState = if ($containerStateByName.ContainsKey("cloudtenants-postgres")) { $containerStateByName["cloudtenants-postgres"] } else { $null }
if ($postgresState -and $postgresState.Exists -and $postgresState.Status -eq "running") {
  foreach ($database in $databases) {
    $dbExists = Invoke-Psql -Database "postgres" -Sql "SELECT 1 FROM pg_database WHERE datname = '$database';"
    if ($dbExists.ExitCode -ne 0 -or -not $dbExists.StdOut.Trim()) {
      Add-Check -Status "FAIL" -Check "Database $database" -Details "Database does not exist or cannot be queried." -Action "Run make db-migrate."
      continue
    }

    $migrationCount = Invoke-Psql -Database $database -Sql "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'schema_migrations';"
    if ($migrationCount.ExitCode -ne 0 -or $migrationCount.StdOut.Trim() -ne "1") {
      Add-Check -Status "WARN" -Check "Migrations $database" -Details "schema_migrations table is missing." -Action "Run make db-migrate."
      continue
    }

    $appliedCount = Invoke-Psql -Database $database -Sql "SELECT COUNT(*) FROM schema_migrations;"
    if ($appliedCount.ExitCode -eq 0 -and [int] $appliedCount.StdOut.Trim() -gt 0) {
      Add-Check -Status "PASS" -Check "Migrations $database" -Details "$($appliedCount.StdOut.Trim()) migration(s) applied."
    } else {
      Add-Check -Status "WARN" -Check "Migrations $database" -Details "No migrations recorded." -Action "Run make db-migrate."
    }
  }
} else {
  Add-Check -Status "WARN" -Check "Database migrations" -Details "Postgres is not running; migration checks skipped." -Action "Run make infra-up, then make db-migrate."
}

if ($Json) {
  $checks | ConvertTo-Json -Depth 4
} else {
  $checks | Format-Table -AutoSize `
    @{ Label = "Status"; Expression = { $_.status } },
    @{ Label = "Check"; Expression = { $_.check } },
    @{ Label = "Details"; Expression = { $_.details } },
    @{ Label = "Action"; Expression = { $_.action } }
}

$hasFailure = ($checks | Where-Object { $_.status -eq "FAIL" } | Measure-Object).Count -gt 0
if ($hasFailure) {
  exit 1
}
