# HireBlind

Bias-reduced candidate screening for hiring teams. HireBlind parses, anonymises and scores
applications with an LLM so recruiters evaluate skills and experience first; candidate identity is
only revealed through an explicit, audited action.

## Architecture

```
React (Vite) ──► API Gateway :8080 ──► IAM :8081         ──► hireblind_iam
                  JWT perimeter,      Campaign :8082    ──► hireblind_campaign
                  rate limiting       Processing :8083  ──► hireblind_processing ──► Gemini
                                      Audit :8084       ──► hireblind_audit
```

* **Spring Boot 3 / Java 17** microservices, one PostgreSQL database per service (Flyway migrations).
* **Multi-tenant**: every request is scoped to the caller's company via the JWT `tenant_id` claim.
* **Roles**: `OWNER > ADMIN > RECRUITER > INTERVIEWER`.
* **Service-to-service** calls use short-lived `SERVICE` tokens on `/internal/**` routes that the
  gateway never exposes.
* **Audit trail** is append-only (enforced by database triggers) and tenant-scoped.

Details: [HIREBLIND_CONTEXT.md](HIREBLIND_CONTEXT.md).

## Quick start

Prerequisites: Docker (Compose v2), and Node 20+ for the frontend.

```bash
cp .env.example .env
# Required: set JWT_SECRET (openssl rand -base64 48) and POSTGRES_PASSWORD
docker compose up --build -d
docker compose ps             # wait until all services are healthy

cd frontend
cp .env.example .env.local    # optional: VITE_GOOGLE_CLIENT_ID for Google sign-in
npm ci && npm run dev         # http://localhost:5173
```

Create your company and owner account on the Register page; invite teammates from **Team**.

## Configuration

All settings are environment variables, documented in [.env.example](.env.example). Services refuse
to start without `JWT_SECRET` and a database password. Optional features:

| Feature | Variables |
| :--- | :--- |
| Google sign-in | `GOOGLE_CLIENT_ID` (backend) and `VITE_GOOGLE_CLIENT_ID` (frontend) |
| LLM scoring | `LLM_API_KEY`, `LLM_MODEL_NAME` |
| Email ingestion | `IMAP_ENABLED=true`, `INGESTION_TENANT_ID`, `IMAP_*` |
| Candidate notifications | `MAIL_*` |

## Testing

```bash
mvn -f backend/pom.xml verify                  # unit tests, all services
(cd frontend && npx tsc -b && npm run lint)    # type-check and lint
./test_e2e.sh                                  # E2E against a running stack
```

The E2E script provisions two fresh tenants and checks authentication, cross-tenant isolation,
PII masking, the reveal workflow and audit protections.

## Known limitations / roadmap

* No transactional email yet: invitations are shared as links, and email verification is not
  enforced at sign-in.
* Refresh tokens are stateless (no rotation or revocation list).
* Rate limiting is in-memory per gateway instance; move to Redis when scaling out.
* Resumes submitted as links from the public job page are stored but not yet fetched and scored.
* Shared JWT/security code is duplicated per service; a shared library module is planned.
* Next: AWS deployment with Terraform and CI/CD with GitHub Actions.
