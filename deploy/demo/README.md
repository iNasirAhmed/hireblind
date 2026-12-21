# Demo deployment (single machine + Cloudflare Tunnel)

Runs the whole stack on one machine and publishes it over HTTPS through a Cloudflare Tunnel.
No inbound ports, router changes or public IP are needed. Intended for demos, not production.

```
visitor → Cloudflare (TLS) ⇄ tunnel ⇄ nginx (web) → React build
                                           └ /api/ → api-gateway → services → PostgreSQL
```

## Run

```bash
cp .env.example .env                       # set JWT_SECRET and POSTGRES_PASSWORD

# Build the frontend (no local Node needed)
docker run --rm -v "$PWD/frontend":/app -w /app node:22-alpine sh -c "npm ci && npm run build"

COMPOSE="docker compose -f docker-compose.yml -f deploy/demo/docker-compose.demo.yml"

$COMPOSE up -d --build                     # site on http://localhost:8088
./test_e2e.sh http://localhost:8088        # end-to-end checks

# Publish on your own domain: put the tunnel token in .env as CLOUDFLARE_TUNNEL_TOKEN,
# and point the tunnel's public hostname at http://web:80
$COMPOSE --profile tunnel up -d

# Or get an instant temporary https://<random>.trycloudflare.com URL
$COMPOSE --profile quick up -d
docker logs hireblind-quick-tunnel 2>&1 | grep trycloudflare.com
```

## Demo data without an inbox

Scoring normally starts when a resume arrives by email. For a demo, `seed-resumes.sh` queues
resume files for the same pipeline (sanitising, job matching, LLM scoring, validation):

```bash
deploy/demo/seed-resumes.sh generate                       # fictional sample PDFs in demo-resumes/
deploy/demo/seed-resumes.sh seed demo-resumes <tenant-id>  # queue every .pdf/.docx/.txt
```

Needs `LLM_API_KEY` in `.env` and an ACTIVE job in that tenant; otherwise resumes are stored as
unassigned and are not scored. One sample contains a hidden prompt-injection line to show the
"suspicious submission" flag.

## Notes

* The gateway and nginx are bound to `127.0.0.1`; the tunnel is the only public path.
* nginx forwards the visitor's address (`CF-Connecting-IP`) so per-client rate limiting works.
* Rebuild the frontend after changing `frontend/.env.local` (for example `VITE_GOOGLE_CLIENT_ID`).

## Email

The overlay starts a mail catcher (Mailpit). With `MAIL_HOST=mailpit` and `MAIL_PORT=1025` in
`.env`, every email the services send (invitations, password resets, messages to applicants) is
caught and can be read at <http://localhost:8025>. Nothing is delivered to a real inbox.

To send real email, point `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME` and `MAIL_PASSWORD` at an
SMTP provider, set `MAIL_SMTP_AUTH=true` and `MAIL_SMTP_STARTTLS=true`, and set `APP_PUBLIC_URL`
to the address people use to reach the site, so the links in emails point there.
