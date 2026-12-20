# HireBlind frontend

React 19 + TypeScript + Vite, styled with Tailwind CSS 3.

```bash
npm ci
npm run dev      # http://localhost:5173, proxies /api to the gateway on :8080
npm run build    # type-check and build to dist/
npm run lint
```

## Structure

| Path | Contents |
|---|---|
| `src/index.css`, `tailwind.config.js` | Design tokens (colour, type scale, radius). Pages use semantic names such as `bg-card`, `text-muted-foreground`, `text-danger`; never raw palette colours. |
| `src/components/ui/` | Shared building blocks: button, badge, form fields, dialog, table, tabs, toast, page header, card, empty/loading/error states. |
| `src/components/layout/` | The signed-in application shell (sidebar and navigation). |
| `src/components/auth/`, `src/components/hiring/` | Pieces shared by the sign-in pages and by the job and candidate pages. |
| `src/lib/` | API client, data hooks (`queries.ts`), action hook with feedback (`useAction.ts`), display rules for statuses and scores (`display.ts`), roles, types. |
| `src/pages/` | One file per route. Signed-in pages are loaded on demand. |

## Conventions

* Every request state is handled: loading (skeleton), empty, and error with a retry.
* Every action gives feedback through a toast and refreshes the data it changed.
* Candidate identity is never shown unless the API returns it, which it only does for an
  owner or admin after a reveal.
* Role checks in the UI only hide controls; the API enforces the same rules.

Google sign-in is shown only when `VITE_GOOGLE_CLIENT_ID` is set (see `.env.example`).
