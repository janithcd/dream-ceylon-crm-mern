# Security Policy

## Never Commit

- `.env`
- MongoDB credentials
- JWT secrets
- OpenAI API keys
- Real administrator passwords
- Service-role keys
- Customer exports
- Database backups

## Authentication

- Passwords are hashed with bcrypt.
- JWT tokens protect private routes.
- Inactive administrators are blocked.
- Public administrator registration is disabled.
- Login attempts are rate limited.

## Authorization

Backend permission middleware is the real security boundary.

Frontend guards improve user experience but do not replace backend authorization.

## Public Endpoints

Public inquiry submission is rate limited. Add CAPTCHA verification before connecting the production website.

## Production Requirements

- Use HTTPS
- Use a strong JWT secret
- Restrict CORS
- Restrict MongoDB Atlas network access
- Rotate exposed credentials
- Use separate test and production databases
- Back up MongoDB
- Review activity logs
- Keep packages updated

## Phase 2: automated security checks

- The security workflow runs on pull requests to main, main pushes, manual runs and a weekly schedule.
- Gitleaks examines checked-out Git history with redacted output. A finding requires triage; rotate any genuine exposed secret. Never silence findings using a repository-wide allowlist.
- Trivy scans the freshly built frontend and backend images and the Compose MongoDB image. All high/critical findings are reported; fixable high/critical vulnerabilities fail the scan. Unfixed findings require documented review before deployment.
- CodeQL analyzes JavaScript/TypeScript and reports findings in GitHub code scanning. Review alerts even if the analysis job itself succeeds.
- Dependabot proposes weekly dependency, Dockerfile and workflow updates. Review changes and CI before merging.
- Chromium browser smoke tests use a random Viewer account in the disposable Compose database. They check protected routes, invalid and valid login, refresh, frontend and backend admin authorization, and logout. No production credentials or customer data are used.

A successful security workflow is not a penetration test or certification. Review CodeQL findings, unfixed image vulnerabilities, and any secret findings before releasing. Dynamic scanning and load tests must target an isolated staging environment; no production scanning is authorized by this workflow.
