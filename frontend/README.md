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
| `src/index.css`, `tailwind.config.js` | Design tokens for the light and dark themes (colour, type scale, radius, motion). Pages use semantic names such as `bg-card`, `text-muted-foreground`, `text-danger`; never raw palette colours. |
| `src/components/ui/` | Shared building blocks: button, badge, form and fields, dropdown, dialog, table, tabs, toast, page header, sections, empty/loading/error states, theme switch, brand mark. |
| `src/components/illustrations/` | The illustration family. Every scene is built from the two shapes in the logo: a circle (a person) and a bar across it. |
| `src/components/layout/` | The signed-in application shell (sidebar, navigation, account menu). |
| `src/components/auth/`, `src/components/hiring/` | Pieces shared by the sign-in pages and by the job and candidate pages. |
| `src/lib/` | API client, data hooks (`queries.ts`), action hook with feedback (`useAction.ts`), form validation messages (`formErrors.ts`), theme (`theme.ts`), display rules for statuses and scores (`display.ts`), roles, types. |
| `src/pages/` | One file per route. Signed-in pages are loaded on demand. |

## Design language

* White canvas, off-white panels, hairlines in place of boxes. A page reads as a document:
  a heading, a rule under it, then content.
* Headlines and large figures are set in Newsreader (serif); everything else in Geist.
* Buttons, badges and tabs are pills. One icon weight throughout.
* Colour is reserved for the illustrations and for status. The illustration colours are not
  tokens and are not used anywhere else.
* Dark mode re-values the same tokens; the choice (light, dark or system) is remembered.
* Motion is quiet and tied to meaning. In the illustrations people arrive, the bar sweeps
  across them, and they drift and grow when pointed at while the bar stays put. In the product
  the one animated moment is a reveal: the bar slides off the avatar. Scores count up, pages and
  menus rise in, and all of it is switched off under `prefers-reduced-motion`.

## Keyboard

`Cmd+K` / `Ctrl+K` opens the command palette anywhere in the workspace: pages, jobs,
candidates (by reference code) and common actions.

On a candidate page: `J` / `K` next and previous candidate for the same job, `S` shortlist,
`R` reject, `?` the list of shortcuts. Shortcuts are ignored while typing or with a dialog open
(`src/lib/useHotkeys.ts`).

## Workspace features

* **Compare** (`/jobs/:id/compare?ids=`): two or three candidates for a job side by side, on
  match, each required skill and anonymised background.
* **Insights** tab on a job: score distribution and how many candidates have each required skill.
* **Pipeline** board: drag a card onto Shortlisted or Rejected. Only moves a person may make
  are accepted; the same actions exist as buttons for keyboard use.
* **Edit job** (`/jobs/:id/edit`): the new-job form in edit mode. Questions and interview steps
  are fixed after creation because the API does not change them.
* **Candidates** list: filters are kept in the address so a view can be shared, and the list
  exports to CSV with no identity fields.

## Hiring beyond the shortlist

* **Interviews**: a shortlisted candidate moves through the job's interview steps (candidate
  page, and the Interviews board on the job). Anyone on the team can leave feedback for a step;
  an interviewer sees colleagues' feedback only after giving their own.
* **Outcome**: an admin marks a candidate as hired. Rejecting can email the candidate a short
  note without showing the recruiter their address.
* **Application answers** and the **rejection reason** are shown on the candidate page.
* **Erase data**: an admin can permanently remove everything held about one candidate.
* **Fairness report** (`/reports`): how many shortlist and reject decisions were made before
  the identity was revealed, measured from the audit log.

## Public pages

* **Application form** (`/apply/:slug`): the resume is uploaded as a PDF or Word file and the
  application is scored in the background. A link can be given instead, but is not scored.
* **Careers page** (`/careers/:company`): every open role at one company.
* **Forgot password** (`/forgot-password`, `/reset-password`).

## Tests

```bash
npm test         # unit tests (Vitest, simulated browser)
```

Tests sit beside the code as `*.test.ts(x)`. They cover the rules that are easy to break
quietly: how a stage is derived, date wording, CSV escaping, form messages, and the shared
components. CI runs lint, tests and the build on every pull request.

## Conventions

* Every request state is handled: loading (skeleton), empty, and error with a retry.
* Every action gives feedback through a toast and refreshes the data it changed.
* Candidate identity is never shown unless the API returns it, which it only does for an
  owner or admin after a reveal.
* Forms use `<Form>`: the rules stay on the inputs (`required`, `type`, `minLength`), and the
  messages appear under the fields in our own wording instead of browser bubbles.
* Role checks in the UI only hide controls; the API enforces the same rules.

## Signing in

The sign-in page asks for the email first, then offers the password or, when the server can
send email, a 6-digit code. Buttons for Google and LinkedIn appear when the server says they
are switched on (`GET /api/auth/providers`); nothing about them is built into the frontend,
and no third-party script is loaded. Pressing one leaves the app for the provider and comes
back to `/auth/callback`, which collects the session from the server.
