resource "aws_cloudwatch_log_group" "ecs_backend" {
  count             = local.deploy_alb_ecs ? 1 : 0
  name              = "/ecs/${local.name_prefix}"
  retention_in_days = var.cloudwatch_log_retention_days
}

resource "aws_sns_topic" "ops_alarms" {
  count = (local.deploy_alb_ecs || local.deploy_rds) && var.alarm_email != "" ? 1 : 0
  name  = "${local.name_prefix}-ops-alarms"
}

resource "aws_sns_topic_subscription" "ops_email" {
  count     = (local.deploy_alb_ecs || local.deploy_rds) && var.alarm_email != "" ? 1 : 0
  topic_arn = aws_sns_topic.ops_alarms[0].arn
  protocol  = "email"
  endpoint  = var.alarm_email
}

locals {
  alarm_actions = length(aws_sns_topic.ops_alarms) > 0 ? [aws_sns_topic.ops_alarms[0].arn] : []
}

resource "aws_cloudwatch_metric_alarm" "alb_5xx" {
  count               = local.deploy_alb_ecs ? 1 : 0
  alarm_name          = "${local.name_prefix}-alb-5xx-high"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "HTTPCode_Target_5XX_Count"
  namespace           = "AWS/ApplicationELB"
  period              = 60
  statistic           = "Sum"
  threshold           = 5
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions

  dimensions = {
    LoadBalancer = aws_lb.api[0].arn_suffix
    TargetGroup  = aws_lb_target_group.ecs[0].arn_suffix
  }
}

resource "aws_cloudwatch_metric_alarm" "ecs_unhealthy_hosts" {
  count               = local.deploy_alb_ecs ? 1 : 0
  alarm_name          = "${local.name_prefix}-unhealthy-targets"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "UnHealthyHostCount"
  namespace           = "AWS/ApplicationELB"
  period              = 60
  statistic           = "Maximum"
  threshold           = 0
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions

  dimensions = {
    LoadBalancer = aws_lb.api[0].arn_suffix
    TargetGroup  = aws_lb_target_group.ecs[0].arn_suffix
  }
}

resource "aws_cloudwatch_metric_alarm" "rds_cpu_high" {
  count               = local.deploy_rds ? 1 : 0
  alarm_name          = "${local.name_prefix}-rds-cpu-high"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  metric_name         = "CPUUtilization"
  namespace           = "AWS/RDS"
  period              = 300
  statistic           = "Average"
  threshold           = 80
  treat_missing_data  = "notBreaching"
  alarm_actions       = local.alarm_actions

  dimensions = {
    DBInstanceIdentifier = aws_db_instance.postgres[0].id
  }
}
