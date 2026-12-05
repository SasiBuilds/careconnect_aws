# CareConnect AWS Cost-Control & Minimum Credit Consumption Strategy

> **Budget Policy (~$80 AWS Promotional Credits):** Keep CareConnect production-grade and secure while spending **$0 extra on AWS right now**. Retain **Neon PostgreSQL** and the existing **Cloud Run** deployment until an explicit traffic, latency, or regulatory requirement justifies migrating compute or database workloads onto AWS.

---

## 1. Current Zero-Cost / Minimal-Spend Baseline

| Component | Recommended Now (Active) | Extra AWS Cost/mo | Notes |
|---|---|---|---|
| **Database** | Neon PostgreSQL (existing verified 13-table schema) | **$0** | Scales cleanly; avoid provisioning Amazon RDS (`~$16–$18/mo`+) prematurely. |
| **App Compute & HTTPS** | Existing Cloud Run deployment (`server.ts` serving API + SPA) | **$0 AWS** | Request-based scale-to-zero; no idle VPC/ALB/NAT baseline. |
| **SMS Notifications (Dev/Prep)** | `LocalDevMockNotificationProvider` + `tel:`/`108`/`112` UI fallback | **$0** | Amazon SNS remains hard-gated behind `SMS_PROVIDER=sns` AND `AWS_SNS_ENABLED=true`. |
| **Terraform AWS Prep Baseline** | `infra/terraform/` with `enable_* = false` and `ecs_desired_count = 0` | **~$0/mo** | Provisioned IAM OIDC role & AWS Budgets alert cost $0; empty ECR / 7-day logs stay near $0 (<$0.50/mo if pushed). |

---

## 2. Hosting Architecture Cost Comparison (`ap-southeast-1` Singapore)

Do **not** assume any AWS service is automatically free past limited sandbox/free-tier allowances. Actual billing models:

| Architecture Option | Billing Model & Fixed Floor | Est. Monthly Cost (`ap-southeast-1`) | Operational Fit & Trade-Offs |
|---|---|---|---|
| **1. Existing Cloud Run + Neon PostgreSQL** *(Recommended Now)* | Pay-per-request compute (scales to 0); Neon free tier DB | **$0 AWS** | Zero new AWS infrastructure burn; preserves `$80` credits completely. |
| **2. AWS App Runner + Neon PostgreSQL** | vCPU/memory billed for provisioned minimum capacity (even idle ~`$5–$12+/mo`) unless manually paused; auto TLS included | **~$8–$20/mo** (active) / **~$0 Compute** (paused) | Eliminates ALB (`~$20–$25/mo`) & NAT Gateway (`~$33–$38/mo`). Simple single-service migration step later. |
| **3. AWS Lambda + HTTP API Gateway v2 + Neon** | 1M Lambda reqs/mo + 400k GB-sec free tier; HTTP API v2 ~$1.00/1M requests | **~$0–$3/mo** (low traffic) | Lowest AWS compute floor, **but** requires wrapping Express (`serverless-http`), handling cold starts, and using Neon HTTP/serverless pooling (avoid AWS RDS Proxy which adds `~$11+/mo` minimum). |
| **4. ECS Fargate + ALB (NAT-free) + Neon** | ALB hourly + LCU (~`$20–$25/mo`) + Fargate 24/7 (`0.25 vCPU / 512 MiB`: ~$10–$12/mo/task) | **~$30–$38/mo** | Strong container control without NAT fees, yet burns `$80` credit in ~2–2.5 months if left running 24/7. |
| **5. Full HA Terraform Stack (2x Fargate + ALB + NAT + RDS)** | NAT Gateway (`~$33–$38/mo`) + ALB + 2x Fargate (`~$38–$44/mo`) + RDS `db.t4g.micro` (`~$16–$18/mo`) | **~$115–$140/mo** | **Avoid on $80 promotional budget** — exhausts credits in ~3 weeks. |

---

## 3. Terraform Resource Classification (`/infra/terraform/`)

All heavy cost generators are guarded by explicit boolean toggles in `/infra/terraform/variables.tf` defaulting to `$0`/near-`$0` prep mode:

| Category | Terraform Resources | Est. Monthly Cost | Default State & Rationale |
|---|---|---|---|
| **Essential Now** *(Safe prep / CI OIDC)* | `aws_ecr_repository.backend` (max 5 untagged/tagged retained via lifecycle policy), `aws_iam_openid_connect_provider.github`, `aws_iam_role.github_actions_deploy`, `aws_budgets_budget.monthly_cost` | **$0–$0.50/mo** | First 2 AWS Budgets are free; IAM OIDC has $0 charge; ECR bills `$0.10/GB-mo` only after pushing images (`~$0.05/mo` for 1–2 small images). |
| **Optional Later** *(Enable only when migrating off Cloud Run/Neon)* | `enable_vpc_network`, `enable_alb_ecs` (`ecs_desired_count = 1`, `ecs_cpu = 256`, `ecs_memory = 512`), `enable_rds` (`db.t4g.micro`, `db_multi_az = false`), `enable_secrets_manager`, `aws_cloudwatch_metric_alarm` | **~$16–$55/mo** (depending on toggles) | Turn on incrementally only after user approval; keep `enable_nat_gateway = false` so single-AZ ECS tasks use public subnets while `aws_security_group.ecs` still blocks all ingress except from `aws_security_group.alb` on port `3000`. |
| **Unnecessary / High-Burn** *(Disabled by default)* | `enable_nat_gateway` (`~$33–$38/mo` idle + data), Multi-AZ RDS (`db_multi_az = true`, doubles DB cost), `ecs_desired_count = 2` HA redundancy, `enable_container_insights = true` | **~$55–$85+/mo extra** | Disabled by default (`false` / `0`). Re-enable only for strict private-subnet egress compliance or funded production traffic. |

### NAT-Free ECS Security Note (`enable_alb_ecs = true`, `enable_nat_gateway = false`)
- Setting `enable_nat_gateway = false` saves **~$33–$38/mo** immediately.
- ECS Fargate tasks run with `assign_public_ip = true` strictly to pull images from ECR and reach external HTTPS APIs (`generativelanguage.googleapis.com`, Neon, SNS), **while `aws_security_group.ecs` restricts inbound port `3000` exclusively to `aws_security_group.alb`**. Direct public internet connections to ECS containers remain blocked.

---

## 4. AWS Budgets & Cost Alerts (Critical Billing Warning)

`/infra/terraform/budgets.tf` configures a monthly cost budget (`monthly_budget_limit_usd = "15"` default) with email alerts at:
- **50% Actual Spend**
- **80% Actual Spend**
- **100% Forecasted Spend**

> **CRITICAL WARNING:** AWS Budgets alerts send notification emails **ONLY**. They do **NOT** automatically stop ECS tasks, delete NAT Gateways/ALBs, stop RDS instances, or halt AWS billing. Whenever testing provisioned resources, always verify active billing in **AWS Billing & Cost Management -> Cost Explorer** and reset `ecs_desired_count = 0` or `enable_* = false` immediately after testing.

---

## 5. Amazon SNS Emergency SMS & India TRAI DLT Rules

1. **No Auto-Spend During Development**: CareConnect runs `LocalDevMockNotificationProvider` by default and gates live AWS SNS calls behind **both** `SMS_PROVIDER=sns` and `AWS_SNS_ENABLED=true`.
2. **Pricing & Account Spend Limit**:
   - Transactional SMS to India (`+91`) / Singapore (`+65`) typically costs **~$0.03–$0.06 USD per SMS** (varies by destination/carrier).
   - Before enabling `AWS_SNS_ENABLED=true`, set a low hard **Account Spend Limit** in AWS Console -> **Amazon SNS -> Text messaging (SMS) -> Text messaging preferences** (e.g., `$5–$10/month`) so SMS loops or abuse cannot drain credits.
3. **SNS Sandbox & India TRAI DLT Requirements**:
   - New AWS accounts start in the **SNS SMS Sandbox** (delivery restricted to manually verified phone numbers).
   - Production transactional SMS delivery to Indian (`+91`) numbers legally requires **TRAI DLT registration** (Principal Entity ID, registered Sender Header such as `CareConnect` / 6-char header, and approved SMS Template IDs) linked in AWS Pinpoint/SNS origination identities.
   - Until DLT approval and sandbox exit are complete, CareConnect preserves SOS safety via in-app real-time alerts, caregiver acknowledgment UI, direct phone `tel:` links, and one-tap `108` / `112` emergency call triggers.
