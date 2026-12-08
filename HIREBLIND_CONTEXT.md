# HireBlind — Comprehensive Platform Context & Architecture Blueprint

This document serves as the absolute, single source of truth for the **HireBlind** codebase. It is designed to provide any Large Language Model (LLM) or incoming software architect with full architectural, security, database, and operational context to confidently continue building, debugging, or scaling the platform.

---

## 1. Project Overview

**HireBlind** is a B2B SaaS HR screening platform designed to eliminate demographic bias from the early stages of hiring. The platform accomplishes this by **automatically parsing, scoring, and anonymizing candidate resumes** before they are reviewed by recruiters.

### Non-Negotiable Core Rules
1. **PII Isolation**: Raw PII (Personally Identifiable Information) must never appear in recruiter-facing response payloads unless an explicit *Reveal Identity* action is executed by an authorized administrator (OWNER or ADMIN role) of the same tenant. Every reveal is audited fail-closed.
2. **Database Isolation**: Each microservice owns its own database schema. **No cross-service table reads or direct joins are allowed**. Cross-service communication occurs strictly via REST APIs.
3. **LLM Statelessness**: The LLM (Gemini) is a stateless processor. It acts purely as a parsing and classification utility and must never be the source of truth for campaigns, candidates, permissions, or audit trails.
4. **Audit Immutability**: All audit records are write-once, read-only, and completely immutable.
5. **Quality Hardening**: Every feature must have proper validation annotations, logging boundaries, and comprehensive unit/integration test coverage.

---

## 2. System Architecture

HireBlind is built as a microservices architecture communicating over REST APIs. The platform exposes a single entry point through an **API Gateway** which handles perimeter security, rate limiting, and route forwarding.

```mermaid
graph TD
    Client[React Frontend] -->|HTTP Port 8080| Gateway[API Gateway]
    
    subgraph Microservices
        Gateway -->|Port 8081| IAM[IAM Service]
        Gateway -->|Port 8082| Campaign[Campaign Service]
        Gateway -->|Port 8083| Processing[Processing Service]
        Gateway -->|Port 8084| Audit[Audit Service]
    end
    
    subgraph Databases
        IAM -->|PostgreSQL| DB_IAM[(hireblind_iam)]
        Campaign -->|PostgreSQL| DB_Campaign[(hireblind_campaign)]
        Processing -->|PostgreSQL| DB_Processing[(hireblind_processing)]
        Audit -->|PostgreSQL| DB_Audit[(hireblind_audit)]
    end

    Processing -->|REST Hops| Audit
    Processing -->|REST Hops| Campaign
```

### Microservice Directory Structure & Port Mapping

| Service | Subdirectory | Port | Responsibilities |
| :--- | :--- | :--- | :--- |
| **API Gateway** | `backend/api-gateway` | `8080` (Public) | Route forwarding, Reactive global CORS/logging, perimeter token signatures & expiration checking. |
| **IAM Service** | `backend/iam-service` | `8081` (Internal) | Authentication, BCrypt password hashing, Google OAuth registration, B2B Tenant partitioning, invite tokens, JWT creation. |
| **Campaign Service**| `backend/campaign-service`| `8082` (Internal) | CRUD for hiring campaigns, pipeline stage configuration, custom screening questions, public/draft statuses. |
| **Processing Service**| `backend/processing-service`| `8083` (Internal) | Candidate resume parsing, LLM-based parsing, scoring, anonymization, candidate file storage, reveal workflows. |
| **Audit Service** | `backend/audit-service` | `8084` (Internal) | Immutable, append-only logs for all platform-wide events (reveal actions, logins, status changes). |

---

## 3. Technology Stack

### Backend Stack
*   **Language**: Java 17
*   **Framework**: Spring Boot 3.x, Spring Web, Spring Cloud Gateway (Reactive)
*   **Security**: Spring Security, JWT (via standard JSON Web Tokens `io.jsonwebtoken:jjwt`), BCrypt
*   **Persistence**: Spring Data JPA, Hibernate, PostgreSQL 16
*   **Migrations**: Flyway Migration Tooling
*   **Logging**: SLF4J, Logback, MDC (Correlation ID tracing)

### Frontend Stack
*   **Language**: TypeScript (Configured with strict type compilation: `"strict": true`)
*   **Framework**: React 19 (Vite 8, React Router 7)
*   **State Management**: Zustand
*   **Data Fetching**: TanStack Query v5 (React Query)
*   **Styling**: Tailwind CSS v3, shadcn/ui, Radix UI primitives, Lucide React icons
*   **Client**: Axios (with centralized `api.ts` response interceptors for 401 token renewals)

---

## 4. Key Data Flows

### A. Authentication & Sign-in Flow
When a user logs in (or utilizes Google OAuth), they receive an short-lived `accessToken` and a long-lived `refreshToken`.

```mermaid
sequenceDiagram
    autonumber
    actor User as Recruiter / Admin
    participant FE as React Frontend
    participant GW as API Gateway
    participant IAM as IAM Service
    participant DB as IAM Database

    User->>FE: Click Login / Input Credentials
    FE->>GW: POST /api/auth/login
    GW->>IAM: Forward downstream
    IAM->>DB: Fetch user by email
    DB-->>IAM: Return user metadata & password hash
    IAM->>IAM: Verify credentials (BCrypt match)
    IAM->>IAM: Generate JWT claims (sub, email, role, tenant_id, type="access")
    IAM-->>GW: Return 200 OK (accessToken + refreshToken)
    GW-->>FE: Deliver token payload
    FE->>FE: Commit tokens to Zustand (authStore)
```

### B. Job Creation & Campaign Publishing Flow
 Hashing out campaigns requires saving pipeline configurations and custom candidate application questions.

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Team Admin / Owner
    participant FE as React Frontend
    participant GW as API Gateway
    participant Camp as Campaign Service
    participant DB as Campaign Database

    Admin->>FE: Fills Job Form & Click Publish
    FE->>FE: Strip local React list IDs from stages/questions
    FE->>GW: POST /api/campaigns (Bearer AccessToken)
    GW->>GW: Verify JWT signature & role (ADMIN or OWNER)
    GW->>Camp: Forward downstream
    Camp->>Camp: Extract Owner User ID from auth principal
    Camp->>Camp: Generate public slug & map JPA entities (CascadeType.ALL)
    Camp->>DB: Persist Campaign, PipelineStages, & ScreeningQuestions
    DB-->>Camp: Return generated IDs (UUID)
    Camp-->>GW: Return 201 Created (CampaignResponse)
    GW-->>FE: Navigate to /jobs list view
```

### C. Resume Ingestion & LLM Processing Flow
Candidates submit applications publicly. The processing service parses, sanitizes, and evaluates the resume.

```mermaid
sequenceDiagram
    autonumber
    actor Cand as Candidate Applicant
    participant FE as Public Form
    participant GW as API Gateway
    participant Proc as Processing Service
    participant LLM as Gemini LLM
    participant DB as Processing Database
    participant Audit as Audit Service

    Cand->>FE: Submit Details & Upload Resume PDF
    FE->>GW: POST /api/submissions/apply
    GW->>Proc: Forward downstream
    Proc->>Proc: Write uploaded file to `/app/resumes/`
    Proc->>Proc: Parse text (PDFbox) & strip raw PII (names, contact info)
    Proc->>LLM: Send sanitized resume text (Extract skills, work history, score)
    LLM-->>Proc: Return structured JSON classification
    Proc->>DB: Save Submission (DRAFT stage), AnonymizedProfile, & ScoringResult
    Proc->>Audit: POST /internal/audit/events (SUBMISSION_RECEIVED)
    Proc-->>GW: Return 201 Created
    GW-->>FE: Render Success Message
```

### D. Identity Reveal Flow (Restricted)
Recruiters review anonymized candidate profiles. If the profile fits, an ADMIN can reveal the identity, which strictly triggers an immutable audit event.

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Administrator
    participant FE as Candidate Detail Page
    participant GW as API Gateway
    participant Proc as Processing Service
    participant DB as Processing Database
    participant Audit as Audit Service

    Admin->>FE: Click "Reveal Candidate Identity"
    FE->>GW: POST /api/submissions/{id}/reveal (Bearer AccessToken)
    GW->>GW: Validate JWT (Role: ADMIN)
    GW->>Proc: Forward downstream
    Proc->>DB: Fetch candidate profile by ID
    DB-->>Proc: Return raw candidate name & email
    Proc->>Audit: POST /internal/audit/events (IDENTITY_REVEALED audit record)
    Audit-->>Proc: 201 Created (Audit event persisted in hireblind_audit)
    Proc-->>GW: Return 200 OK (raw candidateName & candidateEmail)
    GW-->>FE: Reveal real name and contact details on screen
```

---

## 5. Security Architecture

### Multi-tenancy
Every access token carries a `tenant_id` claim. Each service reads it into an `AuthenticatedUser`
principal and scopes **every** user-facing query by it (`campaigns.tenant_id`,
`submissions.tenant_id`, `incoming_messages.tenant_id`, `audit_events.tenant_id`). A resource
owned by another tenant is reported as `404`, so ids cannot be probed. Public applications inherit
the tenant of the (ACTIVE) campaign they target; an IMAP inbox belongs to exactly one tenant
(`INGESTION_TENANT_ID`).

### Roles (hierarchical)
`OWNER > ADMIN > RECRUITER > INTERVIEWER`, configured as a Spring Security `RoleHierarchy` in every service.
*   **INTERVIEWER**: Read anonymised campaigns and candidates.
*   **RECRUITER**: + notes, shortlisting, rejection, inbox (masked).
*   **ADMIN**: + campaign management, team invitations, identity reveal, resume download, audit log.
*   **OWNER**: Created when a company registers; everything an ADMIN can do. Nobody can invite an OWNER or a role above their own.

### Tokens
| `type` claim | Issued by | Accepted where |
| :--- | :--- | :--- |
| `access` | IAM (15 min) | Gateway and all user-facing service routes |
| `refresh` | IAM (24 h) | `POST /auth/refresh` only |
| `invitation` | IAM (7 days, single use) | `POST /auth/accept-invite` only |
| `SERVICE` | processing-service (60 s) | Other services' `/internal/**` routes only; rejected by the gateway |

### Service-to-service API
`/internal/campaigns/**` and `/internal/audit/events` require a `SERVICE` token and are not routed by
the gateway, so they are unreachable from the internet. End users can never write audit events.

### Gateway perimeter
[JwtValidationFilter](backend/api-gateway/src/main/java/com/hireblind/gateway/filter/JwtValidationFilter.java)
accepts only `access` tokens and an explicit allow-list of public endpoints.
[RateLimitFilter](backend/api-gateway/src/main/java/com/hireblind/gateway/filter/RateLimitFilter.java)
limits login, registration, invitation acceptance and public applications per client IP.

---

## 6. Database Schemas & Isolation Model

Each database is created and partitioned on platform initialization using `/infra/init-databases.sql`. Inside each database, Flyway SQL scripts execute automatically on startup.

### IAM Database Schema (`hireblind_iam`)
*   `tenants`: Holds the B2B partitions. Column: `id UUID`, `company_name`, `slug`, `created_at`.
*   `users`: Registered operators. Column: `id UUID`, `email`, `password_hash` (BCrypt), `full_name`, `role` (ADMIN, OWNER, RECRUITER), `tenant_id` (foreign key to `tenants`), `status`.

### Campaign Database Schema (`hireblind_campaign`)
*   `campaigns`: Hiring campaigns. Column: `id UUID`, `title`, `description`, `required_skills_json` (JSONB), `screening_rules_json` (JSONB), `total_vacancies`, `buffer_multiplier`, `public_slug`, `department`, `employment_type`, `location_type`.
*   `pipeline_stages`: Custom hiring pipeline. Column: `id UUID`, `campaign_id` (foreign key to `campaigns`), `name`, `order_index`, `stage_type` (INTAKE, SCREENING, INTERVIEW, OFFER).
*   `screening_questions`: Custom questions. Column: `id UUID`, `campaign_id`, `question_text`, `question_type` (TEXT, LONG_TEXT, BOOLEAN), `is_required`, `options_json`.

### Processing Database Schema (`hireblind_processing`)
*   `submissions`: Candidate records. Column: `id UUID`, `campaign_id` (UUID), `status` (ACTIVE, INACTIVE), `current_stage_id` (UUID), `raw_candidate_name` (PII), `raw_candidate_email` (PII), `resume_file_path`, `revealed` (BOOLEAN).
*   `anonymized_profiles`: Parsed profiles (Zero PII). Column: `id UUID`, `submission_id` (UUID), `summary`, `experience_years`, `skills_json` (JSONB), `work_history_json` (JSONB), `education_json` (JSONB).
*   `scoring_results`: Anonymized LLM evaluation scores. Column: `id UUID`, `submission_id` (UUID), `overall_score` (Integer), `skills_match_score`, `experience_match_score`, `llm_feedback`.

### Audit Database Schema (`hireblind_audit`)
*   `audit_events`: Read-only events. Column: `id UUID`, `event_type` (IDENTITY_REVEALED, LOGIN, CAMPAIGN_CREATED), `actor_id` (UUID), `actor_email`, `entity_id` (UUID), `entity_type`, `description`, `created_at`.

---

## 7. Systemic Code Hardening & History (Resolutions Log)

If an LLM encounters legacy references to issues, consult this log of modifications that successfully secured and hardened the platform:
1.  **Jackson UUID Serialization Conflict**: Jackson originally crashed when deserializing non-UUID strings (`"1"`, etc.) sent from UI form states into UUID fields inside `PipelineStageDto` and `ScreeningQuestionDto`. This was fixed by mapping dynamic React components to submit clean data payloads stripping dummy indexes.
2.  **AuthService Transaction Boundaries**: Resolved transactional lazy initialization crashes during authentication by annotating `AuthService` with `@Transactional`.
3.  **Missing Exception Logging in Campaign/Audit**: Exception handlers originally swallowed backend traces. Centralized `Slf4J` log parameters were integrated into each Advice controller.
4.  **Flyway Dialect Mismatches**: Resolved startup failures across all 4 database-backing microservices by locking Flyway versions and injecting explicit `flyway-database-postgresql` dependency drivers.
5.  **Perimeter Auth Gateway Integration**: Integrated reactive global perimeter token checks inside the API Gateway, stopping raw backend port access directly on public hosts.

---

## 8. Build, Run, & Test Guide

See [README.md](README.md) for setup. In short:
```bash
cp .env.example .env            # set JWT_SECRET and POSTGRES_PASSWORD
docker compose up --build -d    # images build from source (multi-stage)
mvn -f backend/pom.xml verify   # unit tests for every service
./test_e2e.sh                   # end-to-end checks against the running stack
```
No accounts are seeded: create one with `POST /api/auth/register` or the Register page. The
accounts seeded by IAM migration V4 are disabled by V5.
