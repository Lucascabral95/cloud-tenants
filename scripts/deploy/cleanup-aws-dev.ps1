param(
  [string]$Prefix = "cloudtenants-dev",
  [string]$Region = $(if ($env:AWS_REGION) { $env:AWS_REGION } else { "us-east-1" })
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

. (Join-Path $PSScriptRoot "aws-deploy-common.ps1")

Require-Command "aws"

function Get-OptionalPropertyValue {
  param(
    [AllowNull()]$Object,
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

function ConvertTo-StringArray {
  param($Value)

  if ($null -eq $Value) {
    return
  }

  $items = if ($Value -is [System.Array]) { $Value } else { @($Value) }
  $items |
    Where-Object { $null -ne $_ -and -not [string]::IsNullOrWhiteSpace([string]$_) -and [string]$_ -ne "None" -and [string]$_ -ne "null" } |
    ForEach-Object { [string]$_ }
}

function ConvertTo-ObjectArray {
  param($Value)

  if ($null -eq $Value) {
    return
  }

  $items = if ($Value -is [System.Array]) { $Value } else { @($Value) }
  $items | Where-Object { $null -ne $_ }
}

function Invoke-AwsJson {
  param(
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [switch]$IgnoreErrors,
    [int]$TimeoutSeconds = 120
  )

  $parameters = @{
    Arguments      = $Arguments
    Region         = $Region
    OutputFormat   = "json"
    TimeoutSeconds = $TimeoutSeconds
  }
  if ($IgnoreErrors) {
    $parameters.IgnoreErrors = $true
  }

  $output = Invoke-AwsCli @parameters
  if ([string]::IsNullOrWhiteSpace($output)) {
    return $null
  }

  return $output | ConvertFrom-Json
}

function Invoke-AwsNoOutput {
  param(
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [switch]$IgnoreErrors,
    [int]$TimeoutSeconds = 120
  )

  $parameters = @{
    Arguments      = $Arguments
    Region         = $Region
    OutputFormat   = "none"
    TimeoutSeconds = $TimeoutSeconds
  }
  if ($IgnoreErrors) {
    $parameters.IgnoreErrors = $true
  }

  Invoke-AwsCli @parameters | Out-Null
}

function Invoke-AwsNoOutputIgnoring {
  param(
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [Parameter(Mandatory = $true)][string[]]$IgnorePatterns,
    [int]$TimeoutSeconds = 120
  )

  try {
    Invoke-AwsNoOutput -Arguments $Arguments -TimeoutSeconds $TimeoutSeconds
  }
  catch {
    $message = $_.Exception.Message
    foreach ($pattern in $IgnorePatterns) {
      if ($message -like "*$pattern*") {
        Write-Host "Skip AWS warning: $pattern"
        return
      }
    }

    throw
  }
}

function Get-AwsStringList {
  param(
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [string]$Query,
    [int]$TimeoutSeconds = 120
  )

  $effectiveArguments = @($Arguments)
  if (-not [string]::IsNullOrWhiteSpace($Query)) {
    $effectiveArguments += @("--query", $Query)
  }

  $value = Invoke-AwsJson -Arguments $effectiveArguments -IgnoreErrors -TimeoutSeconds $TimeoutSeconds
  return @(ConvertTo-StringArray -Value $value)
}

function Get-AwsFirstString {
  param(
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [string]$Query,
    [int]$TimeoutSeconds = 120
  )

  $values = @(Get-AwsStringList -Arguments $Arguments -Query $Query -TimeoutSeconds $TimeoutSeconds)
  if ($values.Count -eq 0) {
    return $null
  }

  return $values[0]
}

function Wait-UntilMissing {
  param(
    [Parameter(Mandatory = $true)][string]$Label,
    [Parameter(Mandatory = $true)][scriptblock]$GetValue,
    [int]$Attempts = 40,
    [int]$DelaySeconds = 15
  )

  for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
    if (-not (& $GetValue)) {
      Write-Host "$Label deleted"
      return
    }

    Start-Sleep -Seconds $DelaySeconds
  }

  throw "$Label still exists after waiting."
}

function Remove-IfExists {
  param(
    [Parameter(Mandatory = $true)][scriptblock]$GetId,
    [Parameter(Mandatory = $true)][scriptblock]$RemoveAction,
    [Parameter(Mandatory = $true)][string]$Label
  )

  $id = & $GetId
  if ([string]::IsNullOrWhiteSpace($id)) {
    Write-Host "Skip $Label (not found)"
    return
  }

  Write-Host "Delete $Label -> $id"
  & $RemoveAction $id
}

function Get-ActiveEcsClusterArn {
  param([Parameter(Mandatory = $true)][string]$ClusterName)

  $response = Invoke-AwsJson -Arguments @("ecs", "describe-clusters", "--clusters", $ClusterName) -IgnoreErrors
  $clusters = @(ConvertTo-ObjectArray -Value (Get-OptionalPropertyValue -Object $response -Name "clusters"))
  foreach ($cluster in $clusters) {
    $status = Get-OptionalPropertyValue -Object $cluster -Name "status"
    if ($status -ne "INACTIVE") {
      return (Get-OptionalPropertyValue -Object $cluster -Name "clusterArn")
    }
  }

  return $null
}

function Remove-EcsClusterIfExists {
  param([Parameter(Mandatory = $true)][string]$ClusterName)

  $clusterArn = Get-ActiveEcsClusterArn -ClusterName $ClusterName
  if ([string]::IsNullOrWhiteSpace($clusterArn)) {
    Write-Host "Skip ECS cluster $ClusterName (not found)"
    return
  }

  $serviceArns = @(Get-AwsStringList -Arguments @("ecs", "list-services", "--cluster", $clusterArn) -Query "serviceArns")
  foreach ($serviceArn in $serviceArns) {
    Write-Host "Scale ECS service to zero -> $serviceArn"
    Invoke-AwsNoOutputIgnoring `
      -Arguments @("ecs", "update-service", "--cluster", $clusterArn, "--service", $serviceArn, "--desired-count", "0") `
      -IgnorePatterns @("ServiceNotFoundException", "ClusterNotFoundException") `
      -TimeoutSeconds 180
  }

  foreach ($serviceArn in $serviceArns) {
    Write-Host "Delete ECS service -> $serviceArn"
    Invoke-AwsNoOutputIgnoring `
      -Arguments @("ecs", "delete-service", "--cluster", $clusterArn, "--service", $serviceArn, "--force") `
      -IgnorePatterns @("ServiceNotFoundException", "ClusterNotFoundException") `
      -TimeoutSeconds 180
  }

  if ($serviceArns.Count -gt 0) {
    Write-Host "Wait ECS services inactive"
    Invoke-AwsNoOutputIgnoring `
      -Arguments (@("ecs", "wait", "services-inactive", "--cluster", $clusterArn, "--services") + $serviceArns) `
      -IgnorePatterns @("ServiceNotFoundException", "ClusterNotFoundException") `
      -TimeoutSeconds 1800
  }

  foreach ($desiredStatus in @("RUNNING", "PENDING")) {
    $taskArns = @(Get-AwsStringList -Arguments @("ecs", "list-tasks", "--cluster", $clusterArn, "--desired-status", $desiredStatus) -Query "taskArns")
    foreach ($taskArn in $taskArns) {
      Write-Host "Stop ECS task -> $taskArn"
      Invoke-AwsNoOutputIgnoring `
        -Arguments @("ecs", "stop-task", "--cluster", $clusterArn, "--task", $taskArn, "--reason", "cloudtenants dev reset") `
        -IgnorePatterns @("TaskNotFoundException", "ClusterNotFoundException") `
        -TimeoutSeconds 120
    }

    if ($taskArns.Count -gt 0) {
      Write-Host "Wait ECS tasks stopped"
      Invoke-AwsNoOutputIgnoring `
        -Arguments (@("ecs", "wait", "tasks-stopped", "--cluster", $clusterArn, "--tasks") + $taskArns) `
        -IgnorePatterns @("TaskNotFoundException", "ClusterNotFoundException") `
        -TimeoutSeconds 1200
    }
  }

  for ($attempt = 1; $attempt -le 10; $attempt++) {
    try {
      Write-Host "Delete ECS cluster -> $clusterArn"
      Invoke-AwsNoOutputIgnoring `
        -Arguments @("ecs", "delete-cluster", "--cluster", $clusterArn) `
        -IgnorePatterns @("ClusterNotFoundException") `
        -TimeoutSeconds 120
      break
    }
    catch {
      if ($_.Exception.Message -notlike "*ClusterContainsServicesException*" -or $attempt -eq 10) {
        throw
      }

      Write-Host "ECS cluster still has active services; retrying cleanup."
      Start-Sleep -Seconds 20
    }
  }

  Wait-UntilMissing -Label "ECS cluster" -GetValue { Get-ActiveEcsClusterArn -ClusterName $ClusterName } -Attempts 30 -DelaySeconds 10
}

function Get-LoadBalancerArn {
  param([Parameter(Mandatory = $true)][string]$Name)

  return Get-AwsFirstString -Arguments @("elbv2", "describe-load-balancers", "--names", $Name) -Query "LoadBalancers[0].LoadBalancerArn"
}

function Remove-AlbIfExists {
  param([Parameter(Mandatory = $true)][string]$Name)

  $loadBalancerArn = Get-LoadBalancerArn -Name $Name
  if ([string]::IsNullOrWhiteSpace($loadBalancerArn)) {
    Write-Host "Skip ALB $Name (not found)"
    return
  }

  Write-Host "Delete ALB -> $loadBalancerArn"
  $listenerArns = @(Get-AwsStringList -Arguments @("elbv2", "describe-listeners", "--load-balancer-arn", $loadBalancerArn) -Query "Listeners[].ListenerArn")
  foreach ($listenerArn in $listenerArns) {
    $ruleArns = @(Get-AwsStringList -Arguments @("elbv2", "describe-rules", "--listener-arn", $listenerArn) -Query "Rules[?Priority!='default'].RuleArn")
    foreach ($ruleArn in $ruleArns) {
      Write-Host "Delete ALB rule -> $ruleArn"
      Invoke-AwsNoOutputIgnoring -Arguments @("elbv2", "delete-rule", "--rule-arn", $ruleArn) -IgnorePatterns @("RuleNotFound") -TimeoutSeconds 120
    }

    Write-Host "Delete ALB listener -> $listenerArn"
    Invoke-AwsNoOutputIgnoring -Arguments @("elbv2", "delete-listener", "--listener-arn", $listenerArn) -IgnorePatterns @("ListenerNotFound") -TimeoutSeconds 120
  }

  Invoke-AwsNoOutputIgnoring -Arguments @("elbv2", "delete-load-balancer", "--load-balancer-arn", $loadBalancerArn) -IgnorePatterns @("LoadBalancerNotFound") -TimeoutSeconds 120
  Invoke-AwsNoOutputIgnoring -Arguments @("elbv2", "wait", "load-balancers-deleted", "--load-balancer-arns", $loadBalancerArn) -IgnorePatterns @("LoadBalancerNotFound") -TimeoutSeconds 1200
}

function Get-TargetGroupArn {
  param([Parameter(Mandatory = $true)][string]$Name)

  return Get-AwsFirstString -Arguments @("elbv2", "describe-target-groups", "--names", $Name) -Query "TargetGroups[0].TargetGroupArn"
}

function Remove-TargetGroupIfExists {
  param([Parameter(Mandatory = $true)][string]$Name)

  for ($attempt = 1; $attempt -le 10; $attempt++) {
    $targetGroupArn = Get-TargetGroupArn -Name $Name
    if ([string]::IsNullOrWhiteSpace($targetGroupArn)) {
      Write-Host "Skip Target group $Name (not found)"
      return
    }

    try {
      Write-Host "Delete Target group $Name -> $targetGroupArn"
      Invoke-AwsNoOutputIgnoring -Arguments @("elbv2", "delete-target-group", "--target-group-arn", $targetGroupArn) -IgnorePatterns @("TargetGroupNotFound") -TimeoutSeconds 120
      return
    }
    catch {
      if ($_.Exception.Message -notlike "*ResourceInUse*" -or $attempt -eq 10) {
        throw
      }

      Write-Host "Target group $Name is still in use; waiting before retry."
      Start-Sleep -Seconds 20
    }
  }
}

function Get-ElasticacheReplicationGroup {
  param([Parameter(Mandatory = $true)][string]$ReplicationGroupId)

  $response = Invoke-AwsJson -Arguments @("elasticache", "describe-replication-groups", "--replication-group-id", $ReplicationGroupId) -IgnoreErrors
  $groups = @(ConvertTo-ObjectArray -Value (Get-OptionalPropertyValue -Object $response -Name "ReplicationGroups"))
  if ($groups.Count -eq 0) {
    return $null
  }

  return $groups[0]
}

function Remove-ElasticacheIfExists {
  param([Parameter(Mandatory = $true)][string]$Name)

  $group = Get-ElasticacheReplicationGroup -ReplicationGroupId $Name
  if ($null -eq $group) {
    Write-Host "Skip ElastiCache replication group $Name (not found)"
  }
  else {
    $status = Get-OptionalPropertyValue -Object $group -Name "Status"
    if ($status -eq "deleting") {
      Write-Host "ElastiCache replication group already deleting -> $Name"
    }
    else {
      Write-Host "Delete ElastiCache replication group -> $Name"
      Invoke-AwsNoOutputIgnoring `
        -Arguments @("elasticache", "delete-replication-group", "--replication-group-id", $Name, "--no-retain-primary-cluster") `
        -IgnorePatterns @("ReplicationGroupNotFoundFault", "InvalidReplicationGroupState") `
        -TimeoutSeconds 180
    }

    Wait-UntilMissing -Label "ElastiCache replication group" -GetValue { Get-ElasticacheReplicationGroup -ReplicationGroupId $Name } -Attempts 80 -DelaySeconds 20
  }

  for ($attempt = 1; $attempt -le 10; $attempt++) {
    $subnetGroupName = Get-AwsFirstString -Arguments @("elasticache", "describe-cache-subnet-groups", "--cache-subnet-group-name", $Name) -Query "CacheSubnetGroups[0].CacheSubnetGroupName"
    if ([string]::IsNullOrWhiteSpace($subnetGroupName)) {
      Write-Host "Skip ElastiCache subnet group $Name (not found)"
      return
    }

    try {
      Write-Host "Delete ElastiCache subnet group -> $Name"
      Invoke-AwsNoOutputIgnoring -Arguments @("elasticache", "delete-cache-subnet-group", "--cache-subnet-group-name", $Name) -IgnorePatterns @("CacheSubnetGroupNotFoundFault") -TimeoutSeconds 120
      return
    }
    catch {
      if ($_.Exception.Message -notlike "*CacheSubnetGroupInUse*" -or $attempt -eq 10) {
        throw
      }

      Write-Host "ElastiCache subnet group is still in use; waiting before retry."
      Start-Sleep -Seconds 20
    }
  }
}

function Get-MqBrokerId {
  param([Parameter(Mandatory = $true)][string]$BrokerName)

  return Get-AwsFirstString -Arguments @("mq", "list-brokers") -Query "BrokerSummaries[?BrokerName=='$BrokerName'].BrokerId | [0]"
}

function Remove-MqBrokerIfExists {
  param([Parameter(Mandatory = $true)][string]$BrokerName)

  $brokerId = Get-MqBrokerId -BrokerName $BrokerName
  if ([string]::IsNullOrWhiteSpace($brokerId)) {
    Write-Host "Skip MQ broker $BrokerName (not found)"
    return
  }

  Write-Host "Delete MQ broker -> $BrokerName"
  Invoke-AwsNoOutputIgnoring -Arguments @("mq", "delete-broker", "--broker-id", $brokerId) -IgnorePatterns @("NotFoundException", "DELETION_IN_PROGRESS") -TimeoutSeconds 120
  Wait-UntilMissing -Label "MQ broker" -GetValue { Get-MqBrokerId -BrokerName $BrokerName } -Attempts 90 -DelaySeconds 20
}

function Get-RdsInstance {
  param([Parameter(Mandatory = $true)][string]$DbInstanceIdentifier)

  $response = Invoke-AwsJson -Arguments @("rds", "describe-db-instances", "--db-instance-identifier", $DbInstanceIdentifier) -IgnoreErrors
  $instances = @(ConvertTo-ObjectArray -Value (Get-OptionalPropertyValue -Object $response -Name "DBInstances"))
  if ($instances.Count -eq 0) {
    return $null
  }

  return $instances[0]
}

function Remove-RdsInstanceIfExists {
  param([Parameter(Mandatory = $true)][string]$DbInstanceIdentifier)

  $instance = Get-RdsInstance -DbInstanceIdentifier $DbInstanceIdentifier
  if ($null -eq $instance) {
    Write-Host "Skip RDS instance $DbInstanceIdentifier (not found)"
    return
  }

  $status = Get-OptionalPropertyValue -Object $instance -Name "DBInstanceStatus"
  if ($status -eq "deleting") {
    Write-Host "RDS instance already deleting -> $DbInstanceIdentifier"
  }
  else {
    if ($status -ne "available" -and $status -ne "stopped" -and $status -ne "failed") {
      Write-Host "Wait RDS instance to become deletable -> $DbInstanceIdentifier"
      Invoke-AwsNoOutputIgnoring -Arguments @("rds", "wait", "db-instance-available", "--db-instance-identifier", $DbInstanceIdentifier) -IgnorePatterns @("DBInstanceNotFound") -TimeoutSeconds 3600
    }

    $deletionProtection = Get-OptionalPropertyValue -Object $instance -Name "DeletionProtection"
    if ($deletionProtection -eq $true) {
      if ($status -ne "available") {
        Write-Host "Wait RDS instance available before disabling deletion protection"
        Invoke-AwsNoOutputIgnoring -Arguments @("rds", "wait", "db-instance-available", "--db-instance-identifier", $DbInstanceIdentifier) -IgnorePatterns @("DBInstanceNotFound") -TimeoutSeconds 3600
      }

      Write-Host "Disable RDS deletion protection -> $DbInstanceIdentifier"
      Invoke-AwsNoOutputIgnoring -Arguments @("rds", "modify-db-instance", "--db-instance-identifier", $DbInstanceIdentifier, "--no-deletion-protection", "--apply-immediately") -IgnorePatterns @("DBInstanceNotFound") -TimeoutSeconds 180
      Invoke-AwsNoOutputIgnoring -Arguments @("rds", "wait", "db-instance-available", "--db-instance-identifier", $DbInstanceIdentifier) -IgnorePatterns @("DBInstanceNotFound") -TimeoutSeconds 3600
    }

    Write-Host "Delete RDS instance -> $DbInstanceIdentifier"
    for ($attempt = 1; $attempt -le 3; $attempt++) {
      try {
        Invoke-AwsNoOutputIgnoring `
          -Arguments @("rds", "delete-db-instance", "--db-instance-identifier", $DbInstanceIdentifier, "--skip-final-snapshot", "--delete-automated-backups") `
          -IgnorePatterns @("DBInstanceNotFound") `
          -TimeoutSeconds 180
        break
      }
      catch {
        if ($_.Exception.Message -notlike "*InvalidDBInstanceState*" -or $attempt -eq 3) {
          throw
        }

        Write-Host "RDS instance is not deletable yet; waiting before retry."
        Invoke-AwsNoOutputIgnoring -Arguments @("rds", "wait", "db-instance-available", "--db-instance-identifier", $DbInstanceIdentifier) -IgnorePatterns @("DBInstanceNotFound") -TimeoutSeconds 3600
      }
    }
  }

  Invoke-AwsNoOutputIgnoring -Arguments @("rds", "wait", "db-instance-deleted", "--db-instance-identifier", $DbInstanceIdentifier) -IgnorePatterns @("DBInstanceNotFound") -TimeoutSeconds 5400
  Write-Host "RDS instance deleted"
}

function Remove-RdsParameterGroupIfExists {
  param([Parameter(Mandatory = $true)][string]$Name)

  Remove-IfExists `
    -Label "RDS parameter group" `
    -GetId { Get-AwsFirstString -Arguments @("rds", "describe-db-parameter-groups", "--db-parameter-group-name", $Name) -Query "DBParameterGroups[0].DBParameterGroupName" } `
    -RemoveAction {
      param($id)
      Invoke-AwsNoOutputIgnoring -Arguments @("rds", "delete-db-parameter-group", "--db-parameter-group-name", $id) -IgnorePatterns @("DBParameterGroupNotFound") -TimeoutSeconds 120
    }
}

function Remove-RdsSubnetGroupIfExists {
  param([Parameter(Mandatory = $true)][string]$Name)

  for ($attempt = 1; $attempt -le 10; $attempt++) {
    $subnetGroupName = Get-AwsFirstString -Arguments @("rds", "describe-db-subnet-groups", "--db-subnet-group-name", $Name) -Query "DBSubnetGroups[0].DBSubnetGroupName"
    if ([string]::IsNullOrWhiteSpace($subnetGroupName)) {
      Write-Host "Skip RDS subnet group $Name (not found)"
      return
    }

    try {
      Write-Host "Delete RDS subnet group -> $Name"
      Invoke-AwsNoOutputIgnoring -Arguments @("rds", "delete-db-subnet-group", "--db-subnet-group-name", $Name) -IgnorePatterns @("DBSubnetGroupNotFound") -TimeoutSeconds 120
      return
    }
    catch {
      if ((($_.Exception.Message -notlike "*InvalidDBSubnetGroupStateFault*") -and ($_.Exception.Message -notlike "*is currently in use*")) -or $attempt -eq 10) {
        throw
      }

      Write-Host "RDS subnet group is still in use; waiting before retry."
      Start-Sleep -Seconds 20
    }
  }
}

function Wait-ServiceDiscoveryOperation {
  param([string]$OperationId)

  if ([string]::IsNullOrWhiteSpace($OperationId)) {
    return
  }

  for ($attempt = 1; $attempt -le 80; $attempt++) {
    $operation = Invoke-AwsJson -Arguments @("servicediscovery", "get-operation", "--operation-id", $OperationId) -IgnoreErrors
    $status = Get-OptionalPropertyValue -Object (Get-OptionalPropertyValue -Object $operation -Name "Operation") -Name "Status"
    if ($status -eq "SUCCESS") {
      return
    }

    if ($status -eq "FAIL") {
      throw "Cloud Map operation $OperationId failed."
    }

    Start-Sleep -Seconds 5
  }

  throw "Cloud Map operation $OperationId did not complete."
}

function Remove-CloudMapNamespaceIfExists {
  param([Parameter(Mandatory = $true)][string]$NamespaceName)

  $namespaceId = Get-AwsFirstString -Arguments @("servicediscovery", "list-namespaces") -Query "Namespaces[?Name=='$NamespaceName'].Id | [0]"
  if ([string]::IsNullOrWhiteSpace($namespaceId)) {
    Write-Host "Skip Cloud Map namespace $NamespaceName (not found)"
    return
  }

  $serviceIds = @(Get-AwsStringList -Arguments @("servicediscovery", "list-services", "--filters", "Name=NAMESPACE_ID,Values=$namespaceId,Condition=EQ") -Query "Services[].Id")
  foreach ($serviceId in $serviceIds) {
    $instanceIds = @(Get-AwsStringList -Arguments @("servicediscovery", "list-instances", "--service-id", $serviceId) -Query "Instances[].Id")
    foreach ($instanceId in $instanceIds) {
      Write-Host "Deregister Cloud Map instance -> $instanceId"
      $operation = Invoke-AwsJson -Arguments @("servicediscovery", "deregister-instance", "--service-id", $serviceId, "--instance-id", $instanceId) -IgnoreErrors
      Wait-ServiceDiscoveryOperation -OperationId (Get-OptionalPropertyValue -Object $operation -Name "OperationId")
    }

    Write-Host "Delete Cloud Map service -> $serviceId"
    Invoke-AwsNoOutputIgnoring -Arguments @("servicediscovery", "delete-service", "--id", $serviceId) -IgnorePatterns @("ServiceNotFound", "ResourceInUse") -TimeoutSeconds 120
  }

  Write-Host "Delete Cloud Map namespace $NamespaceName"
  $deleteNamespaceOperation = Invoke-AwsJson -Arguments @("servicediscovery", "delete-namespace", "--id", $namespaceId) -IgnoreErrors
  Wait-ServiceDiscoveryOperation -OperationId (Get-OptionalPropertyValue -Object $deleteNamespaceOperation -Name "OperationId")
}

function Remove-IamRoleIfExists {
  param([Parameter(Mandatory = $true)][string]$RoleName)

  $roleNameResult = Get-AwsFirstString -Arguments @("iam", "get-role", "--role-name", $RoleName) -Query "Role.RoleName"
  if ([string]::IsNullOrWhiteSpace($roleNameResult)) {
    Write-Host "Skip IAM role $RoleName (not found)"
    return
  }

  $inlinePolicyNames = @(Get-AwsStringList -Arguments @("iam", "list-role-policies", "--role-name", $RoleName) -Query "PolicyNames")
  foreach ($policyName in $inlinePolicyNames) {
    Write-Host "Delete inline policy $policyName from $RoleName"
    Invoke-AwsNoOutputIgnoring -Arguments @("iam", "delete-role-policy", "--role-name", $RoleName, "--policy-name", $policyName) -IgnorePatterns @("NoSuchEntity") -TimeoutSeconds 120
  }

  $attachedPolicyArns = @(Get-AwsStringList -Arguments @("iam", "list-attached-role-policies", "--role-name", $RoleName) -Query "AttachedPolicies[].PolicyArn")
  foreach ($policyArn in $attachedPolicyArns) {
    Write-Host "Detach managed policy from $RoleName"
    Invoke-AwsNoOutputIgnoring -Arguments @("iam", "detach-role-policy", "--role-name", $RoleName, "--policy-arn", $policyArn) -IgnorePatterns @("NoSuchEntity", "Policy * was not found") -TimeoutSeconds 120
  }

  Write-Host "Delete IAM role $RoleName"
  Invoke-AwsNoOutputIgnoring -Arguments @("iam", "delete-role", "--role-name", $RoleName) -IgnorePatterns @("NoSuchEntity", "DeleteConflict") -TimeoutSeconds 120
}

$lbName = "$Prefix-alb"
$webTgName = "$Prefix-web"
$gatewayTgName = "$Prefix-gateway"
$cacheName = "$Prefix-cache"
$brokerName = "$Prefix-rabbitmq"
$dbName = "$Prefix-postgres"
$dbParameterGroup = "$Prefix-postgres17"
$namespaceName = "dev.cloudtenants.local"
$execRole = "$Prefix-ecs-execution"
$taskRole = "$Prefix-ecs-task"
$clusterName = "$Prefix-cluster"

Remove-EcsClusterIfExists -ClusterName $clusterName
Remove-AlbIfExists -Name $lbName
Remove-TargetGroupIfExists -Name $webTgName
Remove-TargetGroupIfExists -Name $gatewayTgName
Remove-ElasticacheIfExists -Name $cacheName
Remove-MqBrokerIfExists -BrokerName $brokerName
Remove-RdsInstanceIfExists -DbInstanceIdentifier $dbName
Remove-RdsParameterGroupIfExists -Name $dbParameterGroup
Remove-RdsSubnetGroupIfExists -Name $dbName
Remove-IamRoleIfExists -RoleName $execRole
Remove-IamRoleIfExists -RoleName $taskRole
Remove-CloudMapNamespaceIfExists -NamespaceName $namespaceName

Write-Host "Requested cleanup for AWS dev resources with prefix $Prefix."
