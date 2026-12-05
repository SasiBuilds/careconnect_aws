variable "project_name" {
  description = "Application name prefix for AWS resources."
  type        = string
  default     = "careconnect"
}

variable "environment" {
  description = "Deployment environment name (e.g. prod, staging)."
  type        = string
  default     = "prod"
}

variable "aws_region" {
  description = "Primary AWS region."
  type        = string
  default     = "ap-southeast-1"
}

variable "github_repo" {
  description = "GitHub repository in owner/name format allowed to assume the OIDC deploy role."
  type        = string
  default     = "SasiBuilds/careconnect_aws"
}

# ==============================================================================
# Cost-Control Feature Toggles (Default: $0/near-$0 AWS prep baseline)
# Keep Neon PostgreSQL + existing Cloud Run active until AWS migration is needed.
# ==============================================================================
variable "enable_vpc_network" {
  description = "Provision VPC, subnets, IGW, and security groups (required only when enable_alb_ecs or enable_rds is true)."
  type        = bool
  default     = false
}

variable "enable_nat_gateway" {
  description = "Provision NAT Gateway (~$33-$38/mo). When false and enable_alb_ecs is true, ECS tasks use public subnets with ALB-only ingress SG."
  type        = bool
  default     = false
}

variable "enable_alb_ecs" {
  description = "Provision ALB (~$20-$25/mo) and ECS Fargate cluster/service. Keep false while using existing Cloud Run ($0 AWS compute)."
  type        = bool
  default     = false
}

variable "enable_rds" {
  description = "Provision Amazon RDS PostgreSQL (~$16-$18/mo). Keep false while using existing Neon PostgreSQL ($0 AWS DB)."
  type        = bool
  default     = false
}

variable "enable_secrets_manager" {
  description = "Provision Secrets Manager secret containers (~$0.40/secret/mo). Enable only when launching ECS/RDS."
  type        = bool
  default     = false
}

variable "enable_container_insights" {
  description = "Enable ECS Container Insights custom CloudWatch metrics (false saves recurring CloudWatch metric charges)."
  type        = bool
  default     = false
}

variable "cloudwatch_log_retention_days" {
  description = "CloudWatch log retention in days (7 days minimizes recurring log storage cost)."
  type        = number
  default     = 7
}

variable "enable_budget_alert" {
  description = "Create an AWS Budgets monthly cost alert when budget_alert_email is configured (first 2 AWS Budgets are free)."
  type        = bool
  default     = true
}

variable "monthly_budget_limit_usd" {
  description = "Monthly AWS spend alert threshold in USD (alerts only; does NOT automatically stop resources)."
  type        = string
  default     = "15"
}

variable "budget_alert_email" {
  description = "Email address for AWS Budgets cost threshold alerts (50%, 80%, 100% forecasted)."
  type        = string
  default     = ""
}

variable "vpc_cidr" {
  description = "CIDR block for the CareConnect VPC."
  type        = string
  default     = "10.20.0.0/16"
}

variable "single_nat_gateway" {
  description = "When enable_nat_gateway=true, use a single NAT Gateway (~$33-$38/mo vs ~$65+/mo for 2 NATs)."
  type        = bool
  default     = true
}

variable "container_port" {
  description = "Port exposed by the CareConnect backend container."
  type        = number
  default     = 3000
}

variable "ecs_cpu" {
  description = "Fargate task CPU units (256 = 0.25 vCPU low-cost, 512 = 0.5 vCPU)."
  type        = number
  default     = 256
}

variable "ecs_memory" {
  description = "Fargate task memory in MiB."
  type        = number
  default     = 512
}

variable "ecs_desired_count" {
  description = "Number of running ECS Fargate backend tasks (0 prevents idle billing until ready; use 1 for single-AZ or 2 for HA)."
  type        = number
  default     = 0
}

variable "image_tag" {
  description = "Initial Docker image tag in ECR (GitHub Actions updates task revisions on deploy)."
  type        = string
  default     = "initial"
}

variable "acm_certificate_arn" {
  description = "ARN of the validated ACM TLS certificate in ap-southeast-1 for the ALB HTTPS listener (required when enable_alb_ecs=true)."
  type        = string
  default     = ""
}

variable "cors_origin" {
  description = "Comma-separated HTTPS origins allowed to make credentialed browser requests (Amplify URL + custom domain)."
  type        = string
  default     = ""
}

variable "aws_sns_enabled" {
  description = "Set to true ONLY after exiting AWS SNS SMS sandbox and configuring origination/DLT/spend limits."
  type        = bool
  default     = false
}

variable "aws_sns_sender_id" {
  description = "Optional alphanumeric SNS SMS Sender ID (up to 11 chars)."
  type        = string
  default     = "CareConnect"
}

variable "gemini_model" {
  description = "Configured Gemini model name for CareMitra."
  type        = string
  default     = "gemini-4-hydrogen"
}

variable "db_instance_class" {
  description = "RDS PostgreSQL instance class."
  type        = string
  default     = "db.t4g.micro"
}

variable "db_allocated_storage" {
  description = "Initial RDS storage in GiB."
  type        = number
  default     = 20
}

variable "db_max_allocated_storage" {
  description = "Maximum autoscaled RDS storage in GiB."
  type        = number
  default     = 50
}

variable "db_multi_az" {
  description = "Enable Multi-AZ standby for RDS PostgreSQL (doubles RDS compute cost)."
  type        = bool
  default     = false
}

variable "rds_deletion_protection" {
  description = "Protect RDS instance from accidental deletion when enable_rds=true."
  type        = bool
  default     = true
}

variable "db_name" {
  description = "PostgreSQL database name."
  type        = string
  default     = "careconnect"
}

variable "db_username" {
  description = "Master PostgreSQL username for RDS (password is managed automatically by AWS Secrets Manager)."
  type        = string
  default     = "careconnect_admin"
}

variable "alarm_email" {
  description = "Optional email address to subscribe to CloudWatch operational alerts."
  type        = string
  default     = ""
}
