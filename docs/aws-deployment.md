# CareConnect AWS Deployment Guide (`ap-southeast-1` Singapore)

> **Cost-Control First Policy (`~$80` AWS Credit Limit):** Before provisioning any AWS resources, read `/docs/aws-cost-control.md`. Keep the existing **Neon PostgreSQL** database and **Cloud Run** deployment active (`$0` extra AWS cost), and keep `/infra/terraform/terraform.tfvars` at its `enable_* = false` / `ecs_desired_count = 0` prep baseline until you explicitly intend to run AWS compute or RDS.

## 1. Infrastructure-as-Code Decision: Terraform vs AWS CDK
**Recommendation: Terraform (`/infra/terraform/`)**

For CareConnect, Terraform is simpler to maintain than AWS CDK because:
- All resources (VPC, ALB, ECS Fargate, ECR, RDS, Secrets Manager, CloudWatch, Budgets, and GitHub OIDC IAM) are declarative `.tf` files with zero TypeScript CDK construct version drift or `cdk bootstrap` dependency.
- GitHub Actions (`deploy-aws.yml`) pushes immutable Docker tags and updates the ECS task definition natively using OIDC without needing CDK installed in CI.
- You can inspect exact resource diffs (`terraform plan`) and cost impacts before creating any AWS resource.

## 2. Target Architecture
- **Frontend**: AWS Amplify Hosting (`amplify.yml`) serving the Vite React SPA (`dist/`) over HTTPS, configured with `VITE_API_BASE_URL=https://api.<your-domain>`.
- **Edge & TLS**: Application Load Balancer (`alb.tf`) in public subnets terminating TLS 1.3 via ACM and forwarding `/healthz` + `/api/*` to ECS Fargate.
- **Compute**: Amazon ECS Fargate (`ecs.tf`, non-root container user `appuser`) — supports **NAT-free public-subnet mode (`enable_nat_gateway = false`)** with ALB-only port `3000` security group ingress, saving `~$33–$38/mo`.
- **Registry**: Amazon ECR (`ecr.tf`) with immutable image tags, scan-on-push, and 5-image lifecycle retention.
- **Database**: Amazon RDS PostgreSQL 16 (`rds.tf`, gated behind `enable_rds = false` by default) in isolated private DB subnets with `rds.force_ssl = 1` and AWS Secrets Manager password management. Keep Neon PostgreSQL until migration is justified.
- **Credentials**: AWS Secrets Manager (`secrets.tf`, gated behind `enable_secrets_manager = false` by default) injecting `DATABASE_URL`, `SESSION_SECRET`, and `GEMINI_API_KEY` into ECS containers at runtime.
- **Emergency SMS**: Amazon SNS (`server/services/notificationProvider.ts`) authenticated solely via the ECS Task Role (`iam.tf`), activated only when `SMS_PROVIDER=sns` **and** `AWS_SNS_ENABLED=true`.
- **Multi-Instance Rate Limiting**: Shared PostgreSQL store (`RATE_LIMIT_STORE=postgres` in `/server/middleware/rateLimit.ts`) so all ECS tasks share IP rate limits and login lockout counters.
- **Observability & Cost Alerts**: Structured JSON logs (`/server/utils/logger.ts`) shipped to CloudWatch Log Group `/ecs/careconnect-prod` (`7`-day retention default) with PII/medical/credential redaction, CloudWatch alarms (`cloudwatch.tf`), and AWS Budgets email alerts (`budgets.tf`).

## 3. Estimated Monthly Cost Assumptions (`ap-southeast-1` Singapore)
See `/docs/aws-cost-control.md` for full comparison across Cloud Run, App Runner, Lambda, and ECS Fargate. Default Terraform flags keep unprovisioned monthly AWS cost near **$0/mo** (`enable_* = false`, `ecs_desired_count = 0`).

If all optional production services were turned on 24/7 (excluding free-tier credits):

| AWS Service | Baseline Configuration | Est. Monthly Cost (USD) |
|---|---|---|
| ECS Fargate (single low-cost task, `0.25 vCPU / 512 MiB`) | `enable_alb_ecs = true`, `ecs_desired_count = 1` (`2` tasks HA: `~$38–$44/mo`) | ~$10–$12/mo (or `$0` at `ecs_desired_count = 0`) |
| Application Load Balancer | 1 ALB + low LCU traffic (`enable_alb_ecs = true`) | ~$20–$25/mo |
| NAT Gateway (Optional private egress) | `enable_nat_gateway = false` saves full cost | **$0** (or ~$33–$38/mo if enabled) |
| Amazon RDS PostgreSQL (`db.t4g.micro`, 20 GB gp3) | Keep `enable_rds = false` on Neon (`db_multi_az = false`) | **$0** on Neon (or ~$16–$18/mo if enabled) |
| Amazon ECR + Secrets Manager (if enabled) | ECR lifecycle max 5 images; Secrets Manager optional | <$0.50/mo ECR (+~$1.20–$1.60/mo Secrets) |
| CloudWatch Logs & Metrics | `cloudwatch_log_retention_days = 7`, `enable_container_insights = false` | ~$0–$2/mo (low dev/pilot traffic) |
| AWS Amplify Hosting | Standard build minutes & CDN egress | ~$1–$5/mo |
| Amazon SNS SMS | Pay-per-SMS (`~$0.03–$0.06/SMS` SG/IN; keep `aws_sns_enabled = false`) | Usage-based (set account spend limit) |
| **Zero-Waste Prep Baseline (Defaults)** | `enable_* = false`, `ecs_desired_count = 0` | **~$0/mo** |
| **Single-Task NAT-Free ECS + Neon + Amplify** | `enable_alb_ecs = true`, `enable_nat_gateway = false`, `enable_rds = false` | **~$32–$40/mo** |
| **Full HA Reference (2x ECS + ALB + NAT + RDS)** | `ecs_desired_count = 2`, `enable_nat_gateway = true`, `enable_rds = true` | **~$115–$140/mo** *(Avoid on $80 budget)* |

*Note: AWS Budgets alerts (`budgets.tf`) notify by email only and do **not** stop active AWS billing automatically.*

## 4. Required AWS Account Setup & Permissions
Before running Terraform or CI/CD:
1. **IAM Admin / Provisioning Permissions** (for the engineer running initial `terraform apply`): VPC/EC2 networking, ELBv2, ECS, ECR, RDS, Secrets Manager, IAM (`CreateOpenIDConnectProvider`, `CreateRole`), CloudWatch, and ACM.
2. **ACM Certificate** in `ap-southeast-1` covering `api.<your-domain>` (DNS-validated before `terraform apply`).
3. **Amazon SNS Production Exit (Required before setting `AWS_SNS_ENABLED=true`)**:
   - In AWS Console -> Amazon SNS -> Text messaging (SMS), request exit from **SMS Sandbox** (or add verified sandbox test numbers for staging).
   - Set an explicit **Account spend limit** (e.g., `$10–$25/month`).
   - Register Sender ID (`CareConnect`) or Indian DLT template/header IDs if delivering transactional SMS to `+91` numbers.
4. **GitHub Repository Configuration** (`SasiBuilds/careconnect_aws`):
   - **Repository Secret**: `AWS_DEPLOY_ROLE_ARN` = Terraform output `github_actions_deploy_role_arn`.
   - **Repository Variable** (optional if using split Amplify domain): `VITE_API_BASE_URL` = `https://api.<your-domain>`.

## 5. Step-by-Step Deployment Procedure (Not Yet Executed)

1. **Verify Local Docker Image (on a machine with Docker)**:
   ```bash
   docker build -t careconnect-prod:local .
   docker compose --profile fullstack up --build -d
   curl -fsS http://127.0.0.1:3000/api/health?verifySchema=true
   docker compose --profile fullstack down
   ```
2. **Configure & Apply Infrastructure**:
   ```bash
   cd infra/terraform
   cp terraform.tfvars.example terraform.tfvars
   # Edit terraform.tfvars with your acm_certificate_arn and cors_origin
   terraform init
   terraform plan -out=tfplan
   terraform apply tfplan
   ```
3. **Populate AWS Secrets Manager Values** (never paste secrets in shell history/git):
   ```bash
   # Generate strong 64-char SESSION_SECRET:
   openssl rand -hex 32 > /tmp/session_secret.txt
   aws secretsmanager put-secret-value \
     --region ap-southeast-1 \
     --secret-id careconnect/prod/session-secret \
     --secret-string file:///tmp/session_secret.txt
   rm -f /tmp/session_secret.txt

   # Set DATABASE_URL (using RDS endpoint + password from rds_master_user_secret_arn)
   # and GEMINI_API_KEY similarly via AWS Console or `put-secret-value`.
   ```
4. **Push Initial Container Image to ECR** (or trigger `Deploy Backend to AWS ECS Fargate` GitHub Actions workflow after setting `AWS_DEPLOY_ROLE_ARN`).
5. **Run Safe Neon-to-RDS Migration**: Follow `/docs/neon-to-rds-migration.md`.
6. **Connect AWS Amplify**:
   - In AWS Amplify Console (`ap-southeast-1`), connect `SasiBuilds/careconnect_aws` (`main` branch).
   - Amplify automatically detects `/amplify.yml`.
   - Add Amplify build environment variable: `VITE_API_BASE_URL=https://api.<your-domain>`.
   - Add SPA rewrite rule in Amplify Hosting (`Source: </^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json)$)([^.]+$)/>` -> `Target: /index.html`, `Type: 200 (Rewrite)`).
   - Ensure the Amplify domain (`https://main.<id>.amplifyapp.com` and custom domain) is included in Terraform `cors_origin`.
7. **Final Production Verification**:
   - `curl -fsS https://api.<your-domain>/api/health?verifySchema=true` returns `status: "ok"`, `database: "connected"`, `schemaReady: true`.
   - Confirm `SESSION_SECRET` rejection in production if unset, `Secure; HttpOnly; SameSite=None; Partitioned` cookies over HTTPS, and CloudWatch log stream output with zero PII/credentials.
