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

### Assistants (MCP): ChatGPT, Claude

StillTrue can act as an MCP server, so an assistant can read your map and tests and guide you
with them. It works with anything that supports remote MCP connectors (ChatGPT, Claude).
It can read the map, edit it (cards, links, title) and save the test loop (moments, tests,
results, check-ins). Every change is a version, so anything can be seen and undone.
One owner for now: one map, guarded by one key.

1. Make a key and set it on the server as `STILLTRUE_SYNC_KEY` (at least 24 characters):

   ```bash
   openssl rand -base64 32 | tr '+/' '-_' | tr -d '='
   ```

2. In Coolify, add a Persistent Storage volume mounted at `/app/data`, where the synced map is
   kept (`map.json`, and `history/` with every version). Redeploy.
3. In the app: ⋯ → Connect an assistant… → paste the key. The map syncs from then on, on each
   device you connect. If it changed in two places, the app asks which copy to keep.
4. Copy the connector URL from the same dialog into ChatGPT or Claude as a custom connector,
   with no authentication.

The key is part of the connector URL, so treat the URL as a secret: anyone with it can read your
map and add to your tests. Before other people use this, it needs accounts and OAuth instead.

- `GET`/`PUT /api/sync`: the server copy, with `Authorization: Bearer <key>`. A write must name
  the version it builds on, or it gets a 409 with the newer copy.
- History: every write is a version with its source (app, assistant, restore) and a plain summary
  (`src/lib/map/diff.ts`). App edits within 10 minutes merge into one entry. `GET /api/sync/history`,
  `GET /api/sync/history/<n>`, and `POST /api/sync/restore` (saves the old version as a new one).
  In the app: ⋯ → History… shows the map at each version, with changes in amber.
- `POST /api/mcp/<key>`: the MCP server (Streamable HTTP, stateless, JSON answers). Tools:
  `stilltrue_guide` (how to guide, plus what's due), `get_map`, `get_tests`, `whats_next`, and the
  test-loop writes `start_test`, `log_moment`, `plan_test`, `record_result`, `check_in`, the map edits
  `add_card`, `edit_card`, `remove_card`, `link_cards`, `unlink_cards`, `rename_map`, and
  `get_history`, `restore_version`. Writes use the app's own reducer and save on top of the
  current version, retrying once.
  The guide text is in `src/lib/mcp/method.ts`, including the default voice (spare, one question
  at a time, probes vague or avoidant answers).
- Coaching notes: how they want to be coached, saved with the map (`coach.notes`, up to 1,000
  characters). Set in ⋯ → Connect an assistant…, or by asking an assistant (`set_coaching_notes`).
  The guide puts them first; they shape tone, never the method's rules.

### Install as an app

`public/sw.js` is a small service worker (production builds only). Pages load network first
and fall back to the cache offline; `/_next/static` assets are cached once. Bump `VERSION`
in it to drop old caches. "Install app…" in the ⋯ menu uses the browser's install prompt
(Chrome, Edge) or shows steps (Safari: Share → Add to Home Screen, or File → Add to Dock).

Don't set `ANTHROPIC_API_KEY` on a public deployment. Refine falls back to it when a
visitor hasn't entered their own key, so anyone could spend it.

`/map?example` loads a worked example under a banner. It is never saved, so it can't overwrite your map.

## Saving and backups

The map saves to this browser's localStorage (`immunity-map:map:v1`), per origin:
`127.0.0.1:3101` and `localhost:3000` are separate. The ⋯ menu in the header exports the map
as a JSON file and imports one back (with a confirmation before replacing).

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
  in this browser) and is used per request, never stored server-side. With no key entered, the
  server falls back to `ANTHROPIC_API_KEY` or an `ant auth login` profile.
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
