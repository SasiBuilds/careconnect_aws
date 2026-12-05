resource "aws_ecs_cluster" "main" {
  count = local.deploy_alb_ecs ? 1 : 0
  name  = "${local.name_prefix}-cluster"

  setting {
    name  = "containerInsights"
    value = var.enable_container_insights ? "enabled" : "disabled"
  }
}

locals {
  ecs_secrets = var.enable_secrets_manager ? [
    { name = "DATABASE_URL", valueFrom = aws_secretsmanager_secret.database_url[0].arn },
    { name = "SESSION_SECRET", valueFrom = aws_secretsmanager_secret.session_secret[0].arn },
    { name = "GEMINI_API_KEY", valueFrom = aws_secretsmanager_secret.gemini_api_key[0].arn }
  ] : []
}

resource "aws_ecs_task_definition" "backend" {
  count                    = local.deploy_alb_ecs ? 1 : 0
  family                   = "${local.name_prefix}-backend"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = tostring(var.ecs_cpu)
  memory                   = tostring(var.ecs_memory)
  execution_role_arn       = aws_iam_role.ecs_execution.arn
  task_role_arn            = aws_iam_role.ecs_task.arn

  runtime_platform {
    cpu_architecture        = "X86_64"
    operating_system_family = "LINUX"
  }

  container_definitions = jsonencode([
    {
      name      = "careconnect-api"
      image     = "${aws_ecr_repository.backend.repository_url}:${var.image_tag}"
      essential = true
      portMappings = [
        {
          containerPort = var.container_port
          hostPort      = var.container_port
          protocol      = "tcp"
        }
      ]
      environment = [
        { name = "NODE_ENV", value = "production" },
        { name = "PORT", value = tostring(var.container_port) },
        { name = "COOKIE_SECURE", value = "true" },
        { name = "SESSION_TTL_HOURS", value = "168" },
        { name = "CORS_ORIGIN", value = var.cors_origin },
        { name = "AWS_REGION", value = var.aws_region },
        { name = "SMS_PROVIDER", value = "sns" },
        { name = "AWS_SNS_ENABLED", value = tostring(var.aws_sns_enabled) },
        { name = "AWS_SNS_SENDER_ID", value = var.aws_sns_sender_id },
        { name = "AWS_SNS_SMS_TYPE", value = "Transactional" },
        { name = "RATE_LIMIT_STORE", value = "postgres" },
        { name = "PGSSL", value = "true" },
        { name = "PGSSL_CA_PATH", value = "/etc/ssl/certs/rds-global-bundle.pem" },
        { name = "AUTO_MIGRATE", value = "false" },
        { name = "GEMINI_MODEL", value = var.gemini_model },
        { name = "AI_TTS_MODEL", value = "gemini-3.8-flash-lite-tts" }
      ]
      secrets = local.ecs_secrets
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          "awslogs-group"         = aws_cloudwatch_log_group.ecs_backend[0].name
          "awslogs-region"        = var.aws_region
          "awslogs-stream-prefix" = "ecs"
        }
      }
      healthCheck = {
        command = [
          "CMD-SHELL",
          "node -e \"fetch('http://127.0.0.1:3000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\""
        ]
        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 20
      }
    }
  ])
}

resource "aws_ecs_service" "backend" {
  count           = local.deploy_alb_ecs ? 1 : 0
  name            = "${local.name_prefix}-service"
  cluster         = aws_ecs_cluster.main[0].id
  task_definition = aws_ecs_task_definition.backend[0].arn
  desired_count   = var.ecs_desired_count
  launch_type     = "FARGATE"

  health_check_grace_period_seconds = 60

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = local.use_nat ? aws_subnet.private_app[*].id : aws_subnet.public[*].id
    security_groups  = [aws_security_group.ecs[0].id]
    assign_public_ip = !local.use_nat
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.ecs[0].arn
    container_name   = "careconnect-api"
    container_port   = var.container_port
  }

  lifecycle {
    ignore_changes = [task_definition]
  }

  depends_on = [aws_lb_listener.https]
}
