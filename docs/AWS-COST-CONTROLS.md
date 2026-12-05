# CareConnect AWS Cost Controls & Promotional Credit Protection

See also: [`docs/aws-cost-control.md`](aws-cost-control.md) for the detailed per-architecture billing comparison table.

---

## 1. Active `$0` AWS Spend Policy

With an ~$80 AWS promotional credit balance, CareConnect stays production-ready while keeping AWS credit consumption at **$0.00/month** right now:
- **Database:** Keep existing **Neon PostgreSQL** (`$0`) instead of provisioning Amazon RDS (`~$16–$18/mo`).
- **Hosting & TLS:** Keep existing **Google Cloud Run** deployment (`$0` AWS compute) instead of ALB (`~$20–$25/mo`) + 24/7 ECS Fargate (`~$10–$44/mo`) + NAT Gateway (`~$33–$38/mo`).
- **Emergency SMS:** Default to `LocalDevMockNotificationProvider` in non-prod and keep `AWS_SNS_ENABLED=false` in Terraform/runtime until production DLT + sandbox exit are explicitly approved.

---

## 2. Terraform Safe-Default Guardrails (`infra/terraform/`)

All billable AWS components in `infra/terraform/variables.tf` and `infra/terraform/terraform.tfvars.example` default to off/zero:

| Variable | Default | Monthly Cost Avoided |
|---|---|---|
| `enable_vpc_network` | `false` | Gates VPC/subnet/SG stack |
| `enable_nat_gateway` | `false` | Avoids `~$33–$38/mo` NAT Gateway idle & data charges |
| `enable_alb_ecs` | `false` | Avoids `~$20–$25/mo` ALB + ECS service fees |
| `ecs_desired_count` | `0` | Avoids idle Fargate task vCPU/RAM charges |
| `enable_rds` | `false` | Avoids `~$16–$18/mo` RDS PostgreSQL instance fees |
| `db_multi_az` | `false` | Avoids 2x RDS standby surcharge if RDS is later enabled |
| `enable_secrets_manager` | `false` | Avoids `$0.40/secret/mo` charges until ECS/RDS launch |
| `enable_container_insights` | `false` | Avoids custom CloudWatch Container Insights metric charges |
| `aws_sns_enabled` | `false` | Prevents any automated live SNS SMS spend |

`cloudwatch_log_retention_days` defaults to `7` days to bound log storage costs, and `aws_budgets_budget.monthly_cost` (`infra/terraform/budgets.tf`) defaults to `$15/mo` with `50%` actual, `80%` actual, and `100%` forecasted alerts.

---

## 3. Critical Operational Warnings

1. **AWS Budgets Alerts Are Notification-Only:** Budget alerts email your `budget_alert_email` address **only** — they do **not** pause ECS tasks, delete ALBs/NAT Gateways, or stop RDS instances.
2. **Amazon SNS Sandbox & India TRAI DLT Compliance:**
   - New AWS accounts start in the **SNS SMS Sandbox** (only verified phone numbers can receive test SMS).
   - Sending transactional SMS to Indian (`+91`) recipients requires **TRAI DLT registration** (Principal Entity ID, registered Sender ID header, and pre-approved SMS template IDs) associated in AWS SNS/Pinpoint before production activation.
   - Always configure a low hard **SNS Account Spend Limit** (e.g., `$5–$10/month`) before ever setting `AWS_SNS_ENABLED=true`.
   - When SNS is disabled or fails delivery, CareConnect transparently maintains safety via in-app SOS alerts, caregiver ETA acknowledgment, direct `tel:` links, and one-tap `108` / `112` emergency call buttons.
