# CareConnect CI/CD & GitHub Sync Guide

Target GitHub Repository: `https://github.com/SasiBuilds/careconnect_aws` (`main` branch).

---

## 1. GitHub Actions Workflows

### A. `.github/workflows/ci.yml` (`CI Verification`)
Triggers on `pull_request` and `push`:
1. Checks out code and sets up Node.js 22.
2. Installs dependencies safely whether `package-lock.json` is present or absent (`if [ -f package-lock.json ]; then npm ci ...; else npm install ...; fi` — avoids `actions/setup-node` `cache: 'npm'` failures when no lockfile is committed).
3. Runs `npm test`, `npm run lint`, `npm run build`, and `npm run build:server`.
4. Runs `docker build --build-arg VITE_API_BASE_URL="" -t careconnect-ci:check .` to verify the production Docker image compiles cleanly.

### B. `.github/workflows/deploy-aws.yml` (`Deploy Backend to AWS ECS Fargate (Singapore)`)
Triggers on `push` to `main` or manual `workflow_dispatch`:
- **`verify` job**: Runs `npm test`, `npm run lint`, `npm run build`, `npm run build:server`.
- **`deploy` job**: **Disabled on push by default** (`if: github.event_name == 'workflow_dispatch' || vars.ENABLE_AWS_DEPLOY == 'true'`). Zero AWS API calls or ECR pushes occur unless you explicitly enable `vars.ENABLE_AWS_DEPLOY == 'true'` or manually trigger `workflow_dispatch`.
- Uses passwordless **GitHub OIDC (`id-token: write`)** via `aws-actions/configure-aws-credentials@v4` with `${{ secrets.AWS_DEPLOY_ROLE_ARN }}` in `ap-southeast-1`.

---

## 2. Safe GitHub Sync Commands (Windows PowerShell)

Inspect changes first, stage carefully (excluding `.env` or secrets), verify tests/builds, and push safely without `--force`:

```powershell
# 1. Inspect working tree & remote
git status
git remote -v

# 2. If origin is missing or differs, point to SasiBuilds/careconnect_aws:
# git remote add origin https://github.com/SasiBuilds/careconnect_aws.git
# (or git remote set-url origin https://github.com/SasiBuilds/careconnect_aws.git)

# 3. Verify .env and secrets are NOT tracked or staged
git check-ignore -v .env .env.local infra/terraform/terraform.tfvars

# 4. Run full local checks before pushing
npm test
npm run lint
npm run build
npm run build:server

# 5. Stage, commit, and push safely to main
git add .
git status
git commit -m "Complete CareConnect Execution 3: i18n, accessibility, tests, and docs"
git pull --rebase origin main
git push origin main
```

> **Note:** Keep `ENABLE_AWS_DEPLOY` unset (or `'false'`) in GitHub Repository Variables while operating on Cloud Run + Neon so pushing to `main` runs the free `verify` CI checks without triggering AWS ECS deployments.
