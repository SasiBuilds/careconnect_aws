# Secret containers only — populate values securely via AWS CLI or Console after apply.
# Never store plaintext credentials in Terraform files or git.
# Note: AWS Secrets Manager charges ~$0.40/secret/month, so enable_secrets_manager defaults to false
# until you deploy ECS/RDS on AWS.

resource "aws_secretsmanager_secret" "database_url" {
  count                   = var.enable_secrets_manager ? 1 : 0
  name                    = "${var.project_name}/${var.environment}/database-url"
  description             = "PostgreSQL connection URI pointing to Amazon RDS PostgreSQL with sslmode=require"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret" "session_secret" {
  count                   = var.enable_secrets_manager ? 1 : 0
  name                    = "${var.project_name}/${var.environment}/session-secret"
  description             = "HMAC signing secret (64+ hex chars) for CareConnect HttpOnly session cookies"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret" "gemini_api_key" {
  count                   = var.enable_secrets_manager ? 1 : 0
  name                    = "${var.project_name}/${var.environment}/gemini-api-key"
  description             = "Gemini API key for CareMitra AI companion and speech synthesis"
  recovery_window_in_days = 7
}
