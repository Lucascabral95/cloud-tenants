output "secret_arns" {
  value = {
    for service, secret in aws_secretsmanager_secret.service : service => secret.arn
  }
}

output "secret_value_from" {
  value = {
    for service, keys in local.payload_keys : service => {
      for key in keys : key => "${aws_secretsmanager_secret.service[service].arn}:${key}::"
    }
  }
}
