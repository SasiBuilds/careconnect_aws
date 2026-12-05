# IMPORTANT COST-CONTROL WARNING:
# AWS Budgets notifications send alert emails ONLY. They do NOT automatically
# stop, pause, or terminate running AWS resources (ECS, ALB, RDS, NAT Gateway).
# Always verify running resources in AWS Cost Explorer / Billing Console or set
# enable_* flags to false / ecs_desired_count = 0 when not actively testing.

resource "aws_budgets_budget" "monthly_cost" {
  count = var.enable_budget_alert && var.budget_alert_email != "" ? 1 : 0

  name         = "${var.project_name}-${var.environment}-monthly-budget"
  budget_type  = "COST"
  limit_amount = var.monthly_budget_limit_usd
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 50
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.budget_alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.budget_alert_email]
  }
}
