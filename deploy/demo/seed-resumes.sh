#!/usr/bin/env bash
#
# Queue resumes for the processing pipeline without an email inbox (demo use).
#
#   deploy/demo/seed-resumes.sh generate [folder]            # write fictional sample PDFs
#   deploy/demo/seed-resumes.sh seed <folder> <tenant-uuid>  # queue .pdf/.docx/.txt files
#
# Run from the repository root with the stack up. Requires Docker only.
set -euo pipefail

MODE="${1:-}"
FOLDER="${2:-demo-resumes}"
TENANT="${3:-}"
[[ "$MODE" == "generate" || ( "$MODE" == "seed" && -n "$TENANT" ) ]] || { sed -n '3,8p' "$0"; exit 1; }

mkdir -p "$FOLDER"
PGPASSWORD="$(grep '^POSTGRES_PASSWORD=' .env | cut -d= -f2-)"

docker run --rm \
  --network hireblind_default \
  -e PGHOST=postgres -e PGPASSWORD="$PGPASSWORD" \
  -v "$PWD/deploy/demo/seed_resumes.py":/seed_resumes.py:ro \
  -v "$(cd "$FOLDER" && pwd)":/resumes \
  -v hireblind_resume_storage:/app/resumes \
  -v hireblind-seed-pip:/root/.cache/pip \
  python:3.12-slim sh -c "pip install -q --root-user-action=ignore pypdf python-docx 'psycopg[binary]' reportlab \
    && python /seed_resumes.py $MODE /resumes $TENANT"
