output "vpc_id" {
  description = "CareConnect VPC ID (when enable_vpc_network=true)."
  value       = try(aws_vpc.main[0].id, null)
}

output "alb_dns_name" {
  description = "ALB DNS endpoint (when enable_alb_ecs=true)."
  value       = try(aws_lb.api[0].dns_name, null)
}

output "ecr_repository_url" {
  description = "Amazon ECR repository URL for CareConnect backend images."
  value       = aws_ecr_repository.backend.repository_url
}

output "ecs_cluster_name" {
  description = "Amazon ECS cluster name (when enable_alb_ecs=true)."
  value       = try(aws_ecs_cluster.main[0].name, null)
}

output "ecs_service_name" {
  description = "Amazon ECS service name (when enable_alb_ecs=true)."
  value       = try(aws_ecs_service.backend[0].name, null)
}

output "ecs_execution_role_arn" {
  description = "IAM execution role ARN for ECS Fargate tasks."
  value       = aws_iam_role.ecs_execution.arn
}

output "ecs_task_role_arn" {
  description = "IAM runtime task role ARN for Amazon SNS permissions."
  value       = aws_iam_role.ecs_task.arn
}

output "github_actions_deploy_role_arn" {
  description = "IAM Role ARN to store in GitHub repository variable AWS_DEPLOY_ROLE_ARN."
  value       = aws_iam_role.github_actions_deploy.arn
}

output "rds_endpoint" {
  description = "Private Amazon RDS PostgreSQL host:port endpoint (when enable_rds=true)."
  value       = try(aws_db_instance.postgres[0].endpoint, null)
}

output "rds_master_user_secret_arn" {
  description = "Secrets Manager ARN containing the RDS-managed PostgreSQL master password (when enable_rds=true)."
  value       = try(aws_db_instance.postgres[0].master_user_secret[0].secret_arn, null)
}

output "secrets_manager_arns" {
  description = "Secrets Manager ARNs to populate via AWS CLI (when enable_secrets_manager=true)."
  value = var.enable_secrets_manager ? {
    database_url   = aws_secretsmanager_secret.database_url[0].arn
    session_secret = aws_secretsmanager_secret.session_secret[0].arn
    gemini_api_key = aws_secretsmanager_secret.gemini_api_key[0].arn
  } : null
}

output "cloudwatch_log_group" {
  description = "CloudWatch Log Group for backend container logs (when enable_alb_ecs=true)."
  value       = try(aws_cloudwatch_log_group.ecs_backend[0].name, null)
}

output "monthly_budget_name" {
  description = "AWS Budgets monthly spend alert name (when enable_budget_alert=true and budget_alert_email is set)."
  value       = try(aws_budgets_budget.monthly_cost[0].name, null)
}
