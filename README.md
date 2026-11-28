# StillTrue

Find the belief that keeps you stuck, then test whether it’s still true. A paper-styled tool for building and testing an Immunity to Change map (after Kegan & Lahey).

The brand files are in `../brand/` (`stilltrue.svg` outlined, `stilltrue-text.svg` editable). Storage keys and the export format still say `immunity-map`, on purpose: renaming them would lose saved maps.

## Run

```bash
npm install
npm run dev        # http://127.0.0.1:3000
npm run build      # production build + type check
```

## Deploy

Track hardening work and release checks in the [security plan](SECURITY-PLAN.md).

The `Dockerfile` builds a standalone Next.js server that listens on `0.0.0.0:3000`.
On Coolify, use the Dockerfile build pack and port 3000. For the health check, choose
"Container command" with `node healthcheck.js` (the image has no curl or wget).

```bash
docker build -t stilltrue .
docker run -p 127.0.0.1:3000:3000 stilltrue
```

### Feedback emails

"Send feedback…" in the ⋯ menu posts to `/api/feedback`, which emails the message by SMTP.
Any mail service works. Set these on the server (in Coolify: Environment Variables):

| Variable | Required | Notes |
| --- | --- | --- |
| `SMTP_HOST` | yes | e.g. `smtp.resend.com`, `smtp.fastmail.com` |
| `SMTP_USER` | yes | |
| `SMTP_PASS` | yes | An app password or API key, not your main password |
| `SMTP_PORT` | no | Default 587. Use 465 for TLS from the start |
| `FEEDBACK_FROM` | no | Default `StillTrue <SMTP_USER>`. Must be an address the service lets you send from |
| `FEEDBACK_TO` | no | Default `ovie@k3olabs.com` (`src/lib/feedback/email.ts`) |

Without them, the form says sending isn't set up and offers "Email it instead", which opens
the visitor's mail app with their message filled in. The map is never sent. The route ignores
a hidden honeypot field and allows 5 messages per visitor per hour.

### Accounts and sync

StillTrue works without an account: the map stays in the browser. Signing in (⋯ → Sign in to sync…)
syncs it across devices, keeps a history of every change, and lets assistants reach it. Sign-in is
a 6-digit code sent by email (Better Auth's email OTP), then optionally a passkey. A code rather
than a link, because an installed web app on iPhone has its own storage: an emailed link opens the
browser, so it can't sign the installed app in.

Server settings (Coolify: Environment Variables):

| Variable | Required | Notes |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | yes | 32+ random bytes: `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | yes | The site's address, e.g. `https://stilltrue.k3olabs.com`. Passkeys are tied to it |
| `STILLTRUE_OWNER_EMAIL` | for legacy migration | The account that inherits the map synced before accounts |
| `STILLTRUE_ENCRYPTION_KEY` | yes | 32 random bytes, base64: `openssl rand -base64 32`. Encrypts every account's data key. **Keep a copy in a password manager: without it, no map can be read, backups included.** |
| `STILLTRUE_ENCRYPTION_KEY_PREVIOUS` | when changing keys | The old master key, while data keys are re-wrapped to the new one |
| `SMTP_*` | yes | Sign-in codes use the same mail settings as feedback (above) |

Everything lives in one SQLite file, `stilltrue.db`, in `/app/data`: mount a volume there (Coolify:
Persistent Storage, Volume Mount). Better Auth creates its tables on first use. The first time the
owner signs in, the pre-accounts `map.json` and `history/` move into their account and are kept,
renamed, as `map.imported.json` and `history.imported`. For imports made before the app recorded
the importing account ID, `STILLTRUE_OWNER_EMAIL` identifies the owner of those files.

Each account has a separate browser workspace. Signing out opens the signed-out workspace.
Use **Copy the signed-out map…** in Account to copy that map into the signed-in account after confirming.

**Deleting an account** (Account → Delete my account…) removes the account, its map, history,
passkeys and sessions (`DELETE /api/account`). It also removes copies left by the pre-accounts
migration if they belong to that account. It removes the account’s workspace from this browser.
Use **Export map** in the deletion dialog to save a local copy first.

**Encryption at rest** (`src/lib/server/encryption.ts`). Each account has its own random data key.
Its map, history snapshots and change summaries (which quote cards) are sealed with it, AES-256-GCM,
bound to the account and field. Data keys are stored wrapped by `STILLTRUE_ENCRYPTION_KEY`. Emails
and timestamps stay readable; sign-in needs them. On start, any value still in plain text (from
before encryption, or a restored older backup) is sealed and the file is rewritten. Deleting an
account deletes its data key first. Without the key set, production refuses to read or save maps;
local development makes one in `data/dev-encryption.key`.

To change the master key: set the new one as `STILLTRUE_ENCRYPTION_KEY` and the old one as
`STILLTRUE_ENCRYPTION_KEY_PREVIOUS`. Data keys are re-wrapped as accounts are used; keep the old key
until every account has been used (or until backups made before the change have aged out).

**Database backups.** Each day the server copies the database to `/app/data/backups/stilltrue-<date>.db`
and keeps the last 14 (`src/lib/server/backup.ts`, started from `src/instrumentation.ts`). These
undo a bad write or a damaged file, but share the server's disk. Operators access snapshots through
restricted server storage. The former browser download at `/api/backup` returns `410 Gone`.

The active volume also holds `account-deletions.db`, a log of deleted account IDs that stays outside
the snapshots. Keep a current copy of this log separately if you plan to recover on another host.
Use SQLite's backup command to copy the log while the app is running.

Backups are encrypted the same way, so restoring one needs the same `STILLTRUE_ENCRYPTION_KEY`.

To restore a snapshot:

1. Stop the app. Keep the latest `account-deletions.db` in `/app/data`.
2. Create an empty `/app/data/restore-pending` file. Replace `/app/data/stilltrue.db` with the
   snapshot and remove `stilltrue.db-wal` and `stilltrue.db-shm`, if present.
3. Start the app. Startup reapplies recorded deletions, clears restored sessions, and removes
   `restore-pending`. Everyone signs in again. A pending restore requires the deletion log.

The privacy page (`/privacy`) describes all of this in plain words. Update it when storage or sharing changes.

### Email nudges

Opt-in, in ⋯ → Account…: an email when a weekly check-in or a planned test is due
(`src/lib/nudges/due.ts`, `src/lib/server/nudges.ts`). Once an hour the server checks accounts that
turned them on and emails what has newly come due, at most once a day, between 9:00 and 20:00 in the
time zone the browser reported. Each due item is emailed once. The emails never quote the map. Each
one carries a link to `/nudges/off` and a one-click `List-Unsubscribe` header (`POST /api/nudges/off`),
signed with `BETTER_AUTH_SECRET`. Needs the SMTP settings; without them the job doesn't start.

### Assistants (MCP): ChatGPT, Claude

StillTrue is an MCP server, so an assistant can read the map, edit it (cards, links, title) and save
the test loop (moments, tests, results, check-ins). Every change is a version, so anything can be
seen and undone.

**Connecting.** In ChatGPT or Claude, add a connector (custom MCP server) with the address
`https://<site>/api/mcp`. The assistant finds the sign-in itself, sends you to `/connect` to sign in,
then to `/connect/allow` to allow it. ⋯ → Account… shows that address and the connected assistants,
with Disconnect.

How it works (Better Auth plugins, `src/lib/auth/server.ts`):

- `mcp()` makes the site an OAuth server for the MCP resource `<site>/api/mcp`. `jwt()` signs the
  access tokens (1 hour; refresh tokens 30 days). Its own `/token` route is disabled.
- Assistants register by Client ID Metadata Document (`cimd()`) or by open dynamic registration.
  Registering grants nothing: only the person's consent does.
- Discovery is at the site root (`src/app/.well-known/[...path]/route.ts`):
  `/.well-known/oauth-protected-resource/api/mcp` and `/.well-known/oauth-authorization-server/api/auth`.
- `POST /api/mcp` verifies the token (signature, issuer, audience, expiry) and then checks that the
  account still allows that assistant (`src/lib/server/connections.ts`), so Disconnect ends access at
  once. Without a token it answers 401 with a `WWW-Authenticate` pointer to the discovery document.
- Deleting an account removes its connections and tokens. Restoring a backup clears every
  connection, so assistants connect again.

- `GET`/`PUT /api/sync`: the signed-in account’s map. Browser account and sync requests send
  `X-StillTrue-Account` for the account shown in the tab. The server checks it against the session
  cookie. A mismatched or missing account header returns `409 account_changed`. A map write also
  names its base version. If the map changed, the response is `409 conflict` with the newer copy.
- History: every write is a version with its source (app, assistant, restore) and a plain summary
  (`src/lib/map/diff.ts`). App edits within 10 minutes merge into one entry. `GET /api/sync/history`,
  `GET /api/sync/history/<n>`, and `POST /api/sync/restore` (saves the old version as a new one).
  In the app: ⋯ → History… shows the map at each version, with changes in amber.
- `POST /api/mcp`: the MCP server (Streamable HTTP, stateless, JSON answers). Tools:
  `stilltrue_guide` (how to guide, plus what's due), `get_map`, `get_tests`, `whats_next`, and the
  test-loop writes `start_test`, `log_moment`, `plan_test`, `record_result`, `check_in`, the map edits
  `add_card`, `edit_card`, `remove_card`, `link_cards`, `unlink_cards`, `rename_map`, and
  `get_history`, `restore_version`. Writes use the app's own reducer and save on top of the
  current version, retrying once.
  The guide text is in `src/lib/mcp/method.ts`, including the default voice (spare, one question
  at a time, probes vague or avoidant answers).
- Coaching notes: how they want to be coached, saved with the map (`coach.notes`, up to 1,000
  characters). Set in ⋯ → Account…, or by asking an assistant (`set_coaching_notes`).
  The guide puts them first; they shape tone, never the method's rules.

### Install as an app

`public/sw.js` is a small service worker (production builds only). The public app shell loads
without sign-in credentials and falls back to the cache offline. The worker caches static assets
and sends APIs, sign-in, and reminder links straight to the network. Bump `VERSION` to drop old
StillTrue caches. "Install app…" in the ⋯ menu uses the browser's install prompt
(Chrome, Edge) or shows steps (Safari: Share → Add to Home Screen, or File → Add to Dock).

Production AI requests require a key entered in AI settings. Local development can also use
the server's Anthropic credentials.

`/map?example` loads a worked example under a banner. It is never saved, so it can't overwrite your map.

## Saving and backups

Maps, AI reviews, and AI settings save in this browser by workspace and origin.
`127.0.0.1:3101` and `localhost:3000` are separate. On upgrade, a saved map moves to its
recorded account workspace or to the signed-out workspace if it has no recorded owner.
Enter an AI key again for each workspace you use. Older shared reviews and settings stay out of
new AI requests.

The ⋯ menu exports and imports maps as JSON. On a shared device, **Clear data on this device…** signs
out and clears StillTrue workspace data from this browser. Synced maps and downloaded files are separate copies.

## Structure

```
src/
  styles/tokens.css        Design tokens (color via light-dark(), type, space, radius, motion)
  app/                     Routes: / (landing), /map
  lib/
    theme.ts               Theme preference + no-flash init script
    map/                   Domain: types, columns, geometry, reducer, storage, useMapDoc
  components/
    ui/                    Primitives: IconButton, InfoTip, Sheet, PillLink, icons
    site/                  Logo, ThemeToggle, SiteHeader, SiteFooter
    map/                   MapScreen → MapBoard → Lane, Card, Port, Connector, BoardControls
                           useBoardInteractions (drag, wire, hover, selection)
```

## Theming

Every color is a token in `tokens.css` written as `light-dark(light, dark)`.
The theme is just `color-scheme`:

- no `data-theme` on `<html>` → follows the OS
- `data-theme="light"` / `"dark"` → forced

## Responsive layout

The map shows a sliding window of adjacent lanes. `fitLanes` in `lib/map/geometry.ts`
picks how many fit without cards dropping below 196px:

- wide: all five lanes
- laptop / tablet: 4, 3 or 2 lanes. Hidden neighbors appear as rails at the edges
  (click to slide), links into them as dashed stubs with counts, and a mini-map sits in the header.
- phone (content under 640px): one lane at a time (`components/map/phone`). Swipe or use the
  arrows to change lanes. Chips on a card trace its chain; "+" opens a sheet for linking.

## Refine (AI suggestions)

The Refine button reviews the map and adds targeted suggestions: per card (shown as badges)
or for the whole map. Each can be applied (rewrite a card, add a connection, add a card) or dismissed.

- Provider-neutral core in `src/lib/refine/`: prompt and short-id mapping (`prompt.ts`), output
  schema (`schema.ts`, zod), validation (`normalize.ts`), and a `RefineProvider` interface
  (`server/provider.ts`). Adapters live in `server/` (Claude today); `catalog.ts` lists providers
  and models for the UI.
- `POST /api/refine` runs on the local server. The API key comes from AI settings (⋯ menu, stored
  in this browser) and is used per request. In development, an empty key can use
  `ANTHROPIC_API_KEY` or an `ant auth login` profile on the local server.
- The map is sent to the chosen provider when you run Refine.
- Suggestions are Open, Applied, or Dismissed (tabs in the panel). Hovering an open suggestion
  previews its change on the board (dashed link, ghost card, or new text) before you apply it.

## Undo and redo

Every map change is one step in a history (`src/lib/map/history.ts`), up to 100 steps.
Typing in one card is grouped into a single step. Applying a Refine suggestion is one step,
and undoing it reopens the suggestion. Use the header buttons, ⌘Z / ⇧⌘Z, the Undo toast,
or the ⋯ menu on phones. Importing a map starts a fresh history.

## Map interactions

- Drag a card up or down to reorder it in its lane (Alt+↑/↓ from the keyboard).
- Drag a card's right-edge dot onto a card in the next lane to connect them.
- Click the dot to add a new linked card in the next lane.
- Hover a card to trace its chain. Click a connector to remove it.

The map is saved in this browser's localStorage.
