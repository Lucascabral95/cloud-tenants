output "dns_name" {
  value = aws_lb.this.dns_name
}

output "zone_id" {
  value = aws_lb.this.zone_id
}

output "target_group_arns" {
  value = {
    web     = aws_lb_target_group.web.arn
    gateway = aws_lb_target_group.gateway.arn
  }
  depends_on = [
    aws_lb_listener.http,
    aws_lb_listener.https,
    aws_lb_listener_rule.api
  ]
}
