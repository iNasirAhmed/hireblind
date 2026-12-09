#!/usr/bin/env bash
#
# End-to-end smoke test against a running stack (docker compose up).
# Self-contained: provisions two fresh tenants and verifies authentication, tenant isolation,
# PII masking, the reveal workflow and audit logging through the public gateway.
#
# Usage: ./test_e2e.sh [gateway-url]     (default http://localhost:8080)
# Requires: curl, python3

set -euo pipefail

BASE="${1:-http://localhost:8080}/api"
RUN_ID="$(date +%s)$RANDOM"
PASSWORD="E2e-$(python3 -c 'import secrets; print(secrets.token_hex(8))')"
PASS_COUNT=0

fail() { echo "✗ $*" >&2; exit 1; }
pass() { PASS_COUNT=$((PASS_COUNT + 1)); echo "✓ $*"; }
json() { python3 -c "import json,sys; d=json.load(sys.stdin); print($1)"; }

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

# request METHOD PATH [TOKEN] [BODY] -> prints the response body.
# The HTTP status is kept in a file because callers often capture the body with $(...),
# which runs this function in a subshell where a variable would be lost.
request() {
  local method=$1 path=$2 token=${3:-} body=${4:-}
  local args=(-s -o "$WORK_DIR/body" -w '%{http_code}' -X "$method" "$BASE$path" -H 'Content-Type: application/json')
  [[ -n "$token" ]] && args+=(-H "Authorization: Bearer $token")
  [[ -n "$body" ]] && args+=(-d "$body")
  curl "${args[@]}" > "$WORK_DIR/status"
  cat "$WORK_DIR/body"
}

status() { cat "$WORK_DIR/status"; }

expect_status() { [[ "$(status)" == "$1" ]] || fail "$2 (expected HTTP $1, got $(status))"; }

register_and_login() {
  local company=$1 email=$2
  request POST /auth/register "" "{\"companyName\":\"$company\",\"fullName\":\"Owner $company\",\"email\":\"$email\",\"password\":\"$PASSWORD\"}" >/dev/null
  expect_status 201 "register $company"
  request POST /auth/login "" "{\"email\":\"$email\",\"password\":\"$PASSWORD\"}" | json 'd["accessToken"]'
}

echo "Running against $BASE"

# 1. Tenants ────────────────────────────────────────────────────────────────
OWNER_A=$(register_and_login "Acme $RUN_ID" "owner-a-$RUN_ID@example.com")
OWNER_B=$(register_and_login "Globex $RUN_ID" "owner-b-$RUN_ID@example.com")
pass "Registered and signed in two tenants"

request GET /campaigns >/dev/null
expect_status 401 "anonymous access must be rejected"
pass "Anonymous API access rejected"

# 2. Campaign lifecycle ─────────────────────────────────────────────────────
CAMPAIGN=$(request POST /campaigns "$OWNER_A" '{"title":"Backend Engineer","description":"Java","requiredSkills":["Java","SQL"],"totalVacancies":1,"bufferMultiplier":1}')
expect_status 201 "create campaign"
CAMPAIGN_ID=$(echo "$CAMPAIGN" | json 'd["id"]')
SLUG=$(echo "$CAMPAIGN" | json 'd["publicSlug"]')

request GET "/campaigns/public/$SLUG" >/dev/null
expect_status 404 "draft campaigns must not be public"
request POST "/campaigns/$CAMPAIGN_ID/activate" "$OWNER_A" >/dev/null
expect_status 200 "activate campaign"
PUBLIC=$(request GET "/campaigns/public/$SLUG")
expect_status 200 "public job page"
echo "$PUBLIC" | grep -q '"screeningRules"\|"tenantId"\|"ownerUserId"' && fail "public job page leaks internal fields"
pass "Campaign created, activated and published without internal fields"

# 3. Tenant isolation for campaigns ─────────────────────────────────────────
request GET "/campaigns/$CAMPAIGN_ID" "$OWNER_B" >/dev/null
expect_status 404 "other tenant must not see the campaign"
[[ "$(request GET /campaigns "$OWNER_B" | json 'len(d)')" == "0" ]] || fail "other tenant's campaign list is not empty"
request POST "/campaigns/$CAMPAIGN_ID/close" "$OWNER_B" >/dev/null
expect_status 404 "other tenant must not modify the campaign"
pass "Campaigns are isolated between tenants"

# 4. Public application ─────────────────────────────────────────────────────
request POST /submissions/apply "" "{\"campaignId\":\"$CAMPAIGN_ID\",\"candidateName\":\"Alex Candidate\",\"candidateEmail\":\"alex-$RUN_ID@example.com\",\"resumeUrl\":\"https://example.com/alex.pdf\"}" >/dev/null
expect_status 201 "public application"
request POST /submissions/apply "" "{\"campaignId\":\"$CAMPAIGN_ID\",\"candidateName\":\"X\",\"candidateEmail\":\"x@example.com\",\"resumeUrl\":\"/etc/passwd\"}" >/dev/null
expect_status 400 "non-URL resume links must be rejected"
pass "Application accepted; file-path resume links rejected"

# 5. Invite a recruiter ─────────────────────────────────────────────────────
INVITE=$(request POST /iam/invitations "$OWNER_A" "{\"email\":\"recruiter-$RUN_ID@example.com\",\"fullName\":\"Rita Recruiter\",\"role\":\"RECRUITER\"}")
expect_status 201 "invite recruiter"
INVITE_TOKEN=$(echo "$INVITE" | json 'd["invitationToken"]')
request POST /auth/accept-invite "" "{\"token\":\"$INVITE_TOKEN\",\"password\":\"$PASSWORD\"}" >/dev/null
expect_status 204 "accept invitation"
request POST /auth/accept-invite "" "{\"token\":\"$INVITE_TOKEN\",\"password\":\"$PASSWORD\"}" >/dev/null
expect_status 401 "invitations must be single-use"
RECRUITER=$(request POST /auth/login "" "{\"email\":\"recruiter-$RUN_ID@example.com\",\"password\":\"$PASSWORD\"}" | json 'd["accessToken"]')
pass "Recruiter invited, accepted (single use) and signed in"

# 6. Blind review ───────────────────────────────────────────────────────────
SUBMISSIONS=$(request GET "/submissions?campaignId=$CAMPAIGN_ID" "$RECRUITER")
expect_status 200 "list submissions"
SUBMISSION_ID=$(echo "$SUBMISSIONS" | json 'd[0]["id"]')
echo "$SUBMISSIONS" | grep -qi "Alex Candidate\|alex-$RUN_ID" && fail "PII leaked in submission list"
[[ "$(request GET /submissions "$OWNER_B" | json 'len(d)')" == "0" ]] || fail "other tenant can see submissions"
request GET "/submissions/$SUBMISSION_ID" "$OWNER_B" >/dev/null
expect_status 404 "other tenant must not read the submission"
pass "Submissions are anonymised and tenant-isolated"

# 7. Reveal ─────────────────────────────────────────────────────────────────
request POST "/submissions/$SUBMISSION_ID/reveal" "$RECRUITER" >/dev/null
expect_status 403 "recruiters must not reveal identities"
request POST "/submissions/$SUBMISSION_ID/reveal" "$OWNER_B" >/dev/null
expect_status 404 "other tenant must not reveal identities"
REVEAL=$(request POST "/submissions/$SUBMISSION_ID/reveal" "$OWNER_A")
expect_status 200 "owner reveal"
echo "$REVEAL" | grep -q "Alex Candidate" || fail "reveal did not return the identity"
pass "Only the owning tenant's OWNER/ADMIN can reveal identities"

# 8. Audit ──────────────────────────────────────────────────────────────────
request GET "/audit/events?entityId=$SUBMISSION_ID" "$OWNER_A" | grep -q IDENTITY_REVEALED || fail "reveal was not audited"
[[ "$(request GET /audit/events "$OWNER_B" | json 'len(d)')" == "0" ]] || fail "other tenant can read the audit log"
request POST /audit/events "$OWNER_A" '{"actorType":"USER","actorId":"x","actionType":"FORGED","entityType":"X","entityId":"x"}' >/dev/null
[[ "$(status)" == "403" || "$(status)" == "404" ]] || fail "users must not write audit events (got $(status))"
request GET /audit/events "$RECRUITER" >/dev/null
expect_status 403 "recruiters must not read the audit log"
pass "Reveal audited; audit log is tenant-scoped and write-protected"

echo "All $PASS_COUNT checks passed."
