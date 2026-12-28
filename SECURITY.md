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
- Gitleaks examines checked-out Git history and prints only finding metadata, never secret values or source snippets. A finding requires triage; rotate any genuine exposed secret. Never silence findings using a repository-wide allowlist.
- Trivy scans the freshly built frontend and backend images and the derived local/CI MongoDB image. All high/critical findings are reported; fixable high/critical vulnerabilities fail the scan. Unfixed findings require documented review before deployment.
- CodeQL analyzes JavaScript/TypeScript and reports findings in GitHub code scanning. Review alerts even if the analysis job itself succeeds.
- Dependabot proposes weekly dependency, Dockerfile and workflow updates. Review changes and CI before merging.
- Chromium browser smoke tests use a random Viewer account in the disposable Compose database. They check protected routes, invalid and valid login, refresh, frontend and backend admin authorization, and logout. No production credentials or customer data are used.

A successful security workflow is not a penetration test or certification. Review CodeQL findings, unfixed image vulnerabilities, and any secret findings before releasing. Dynamic scanning and load tests must target an isolated staging environment; no production scanning is authorized by this workflow.

### Container remediation notes

The local/CI Compose stack accepts only the two loopback browser origins explicitly listed in its configuration. Production CORS remains separately configured. The frontend runs the maintained slim Nginx image as UID 101 and upgrades Alpine packages at build time. The backend upgrades Alpine and omits unused npm/Corepack/Yarn build tooling.

The local MongoDB image upgrades Ubuntu packages and runs mongod as the existing mongodb user, without unused backup utilities, the root-to-user helper, or the legacy YAML parser. Its direct entrypoint intentionally does not support upstream root initialization or custom configuration parsing. It is for the disposable, private-network Compose stack, not a production database. Use independent supported MongoDB backup tooling or managed database backups for real data; never delete existing volumes as a remediation step.

### Retired historical administrator credential

The project owner confirmed that the old administrator password has been changed.
Three historical Gitleaks findings refer to the same retired credential; it was
also confirmed absent from the current tracked files. The exact three finding
fingerprints are recorded in `.gitleaksignore`. No rule, file, directory, or
new commit is excluded. New findings must still fail the scan. This records the
owner's confirmation, not independent verification of live account rotation or
password reuse on other systems. Never reuse the retired password. The historical
commits still exist; no Git history rewrite was performed.
