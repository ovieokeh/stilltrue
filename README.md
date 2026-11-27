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
