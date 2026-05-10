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

function Get-OptionalPropertyValue {
  param(
    [Parameter(Mandatory = $true)]$Object,
    [Parameter(Mandatory = $true)][string]$Name
  )

  if ($null -eq $Object) {
    return $null
  }

  $property = $Object.PSObject.Properties[$Name]
  if (-not $property) {
    return $null
  }

  return $property.Value
}

function Get-TaskIdFromArn {
  param([Parameter(Mandatory = $true)][string]$TaskArn)

  $parts = $TaskArn -split "/"
  return $parts[$parts.Length - 1]
}

function Get-MigratorLogMessages {
  param(
    [Parameter(Mandatory = $true)][string]$ClusterName,
    [Parameter(Mandatory = $true)][string]$TaskArn,
    [Parameter(Mandatory = $true)][string]$Region
  )

  $namePrefix = $ClusterName -replace "-cluster$", ""
  $logGroup = "/ecs/$namePrefix/db-migrator"
  $taskId = Get-TaskIdFromArn -TaskArn $TaskArn
  $expectedLogStream = "db-migrator/db-migrator/$taskId"

  for ($attempt = 1; $attempt -le 6; $attempt++) {
    $logStreams = @($expectedLogStream)
    $logStreamsJson = Invoke-AwsCli `
      -Arguments @("logs", "describe-log-streams", "--log-group-name", $logGroup, "--log-stream-name-prefix", "db-migrator/") `
      -Region $Region `
      -OutputFormat "json" `
      -IgnoreErrors `
      -TimeoutSeconds 60

    if (-not [string]::IsNullOrWhiteSpace($logStreamsJson)) {
      $streamResponse = $logStreamsJson | ConvertFrom-Json
      if ($streamResponse.logStreams) {
        $matchedStreams = @(
          $streamResponse.logStreams |
            Where-Object { $_.logStreamName -like "*$taskId*" } |
            ForEach-Object { $_.logStreamName }
        )
        $logStreams = @($matchedStreams + $logStreams | Select-Object -Unique)
      }
    }

    foreach ($logStream in $logStreams) {
      $logEventsJson = Invoke-AwsCli `
        -Arguments @("logs", "get-log-events", "--log-group-name", $logGroup, "--log-stream-name", $logStream, "--limit", "80") `
        -Region $Region `
        -OutputFormat "json" `
        -IgnoreErrors `
        -TimeoutSeconds 60

      if (-not [string]::IsNullOrWhiteSpace($logEventsJson)) {
        $logEvents = $logEventsJson | ConvertFrom-Json
        if ($logEvents.events) {
          return @($logEvents.events | ForEach-Object { $_.message })
        }
      }
    }

    Start-Sleep -Seconds 2
  }

  return @()
}

function Format-TaskFailureDetails {
  param(
    [Parameter(Mandatory = $true)][string]$TaskArn,
    [Parameter(Mandatory = $true)]$Task,
    [Parameter(Mandatory = $true)]$Container,
    [Parameter(Mandatory = $true)][string]$ExitCode,
    [string[]]$LogMessages = @()
  )

  $taskStopCode = Get-OptionalPropertyValue -Object $Task -Name "stopCode"
  $taskStoppedReason = Get-OptionalPropertyValue -Object $Task -Name "stoppedReason"
  $containerReason = Get-OptionalPropertyValue -Object $Container -Name "reason"
  $containerImage = Get-OptionalPropertyValue -Object $Container -Name "image"

  $details = @(
    "Database migrator task failed with exit code $ExitCode."
    "Task ARN: $TaskArn"
    "Task status: $($Task.lastStatus)"
    "Task stop code: $taskStopCode"
    "Task stopped reason: $taskStoppedReason"
    "Container status: $($Container.lastStatus)"
    "Container reason: $containerReason"
    "Container image: $containerImage"
  ) | Where-Object { -not [string]::IsNullOrWhiteSpace([string]$_) }

  if ($LogMessages.Count -gt 0) {
    $details += "CloudWatch log tail:"
    $details += @($LogMessages | Select-Object -Last 40 | ForEach-Object { "  $_" })

    if (($LogMessages -join [Environment]::NewLine) -match "different checksum") {
      $details += "Detected migration checksum drift. This protects existing data; for a disposable dev database run make aws-destroy, then make aws-deploy."
    }
  }
  else {
    $details += "CloudWatch log tail: unavailable."
  }

  return ($details -join [Environment]::NewLine)
}

$outputs = Get-TerraformOutputs -TerraformDir $tfDir
$cluster = $outputs.ecs_cluster_name.value
$taskDefinition = $outputs.db_migrator_task_definition_arn.value
$subnets = $outputs.ecs_private_subnet_ids.value
$securityGroups = $outputs.ecs_security_group_ids.value

$networkConfiguration = "awsvpcConfiguration={subnets=[$($subnets -join ',')],securityGroups=[$($securityGroups -join ',')],assignPublicIp=DISABLED}"

Write-Host "Running database migrator task on ECS cluster $cluster..."
$runOutputJson = Invoke-AwsCli `
  -Arguments @("ecs", "run-task", "--cluster", $cluster, "--launch-type", "FARGATE", "--task-definition", $taskDefinition, "--network-configuration", $networkConfiguration, "--count", "1") `
  -Region $Region `
  -OutputFormat "json" `
  -TimeoutSeconds 120

if ([string]::IsNullOrWhiteSpace($runOutputJson)) {
  throw "Could not start database migrator task."
}

$runOutput = $runOutputJson | ConvertFrom-Json
$failureValues = Get-OptionalPropertyValue -Object $runOutput -Name "failures"
$failures = @()
if ($null -ne $failureValues) {
  $failures = @($failureValues)
}
if ($failures.Count -gt 0) {
  $failure = $failures[0]
  $failureArn = Get-OptionalPropertyValue -Object $failure -Name "arn"
  $failureReason = Get-OptionalPropertyValue -Object $failure -Name "reason"
  $failureDetail = Get-OptionalPropertyValue -Object $failure -Name "detail"
  throw "Could not start database migrator task. $failureArn $failureReason $failureDetail"
}

$runTasksValue = Get-OptionalPropertyValue -Object $runOutput -Name "tasks"
$runTasks = @()
if ($null -ne $runTasksValue) {
  $runTasks = @($runTasksValue)
}
$taskArn = if ($runTasks.Count -gt 0) { Get-OptionalPropertyValue -Object $runTasks[0] -Name "taskArn" } else { $null }
if ([string]::IsNullOrWhiteSpace($taskArn)) {
  throw "Could not start database migrator task. ECS returned no task ARN."
}

Invoke-AwsCli `
  -Arguments @("ecs", "wait", "tasks-stopped", "--cluster", $cluster, "--tasks", $taskArn) `
  -Region $Region `
  -OutputFormat "none" `
  -TimeoutSeconds 1200 | Out-Null

$taskJson = Invoke-AwsCli `
  -Arguments @("ecs", "describe-tasks", "--cluster", $cluster, "--tasks", $taskArn) `
  -Region $Region `
  -OutputFormat "json" `
  -TimeoutSeconds 120

$taskDetails = $taskJson | ConvertFrom-Json
$taskDetailsValue = Get-OptionalPropertyValue -Object $taskDetails -Name "tasks"
$tasks = @()
if ($null -ne $taskDetailsValue) {
  $tasks = @($taskDetailsValue)
}
if ($tasks.Count -eq 0) {
  throw "Could not read database migrator task details. ECS returned no task."
}

$task = $tasks[0]
$containersValue = Get-OptionalPropertyValue -Object $task -Name "containers"
$containers = @()
if ($null -ne $containersValue) {
  $containers = @($containersValue)
}
if ($containers.Count -eq 0) {
  throw "Could not read database migrator task details. ECS returned no container."
}

$container = $containers[0]
$exitCodeValue = Get-OptionalPropertyValue -Object $container -Name "exitCode"
$exitCode = if ($null -ne $exitCodeValue) { [string]$exitCodeValue } else { "None" }
$taskStopCode = Get-OptionalPropertyValue -Object $task -Name "stopCode"
$taskStoppedReason = Get-OptionalPropertyValue -Object $task -Name "stoppedReason"
$containerReason = Get-OptionalPropertyValue -Object $container -Name "reason"
$logMessages = Get-MigratorLogMessages -ClusterName $cluster -TaskArn $taskArn -Region $Region

if ($exitCode -eq "None") {
  $details = @(
    "Database migrator task stopped before the container reported an exit code."
    "Task ARN: $taskArn"
    "Task status: $($task.lastStatus)"
    "Task stop code: $taskStopCode"
    "Task stopped reason: $taskStoppedReason"
    "Container status: $($container.lastStatus)"
    "Container reason: $containerReason"
    "Container image: $($container.image)"
  ) | Where-Object { -not [string]::IsNullOrWhiteSpace($_) }

  if ($logMessages.Count -gt 0) {
    $details += "CloudWatch log tail:"
    $details += @($logMessages | Select-Object -Last 40 | ForEach-Object { "  $_" })
  }

  throw ($details -join [Environment]::NewLine)
}

if ($exitCode -ne "0") {
  throw (Format-TaskFailureDetails -TaskArn $taskArn -Task $task -Container $container -ExitCode $exitCode -LogMessages $logMessages)
}

Write-Host "Database migrator task completed successfully."
