# Immunity Map

A paper-styled tool for building an Immunity to Change map (after Kegan & Lahey).

## Run

```bash
npm install
npm run dev        # http://127.0.0.1:3000
npm run build      # production build + type check
```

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
    landing/               MapPreview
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

## Map interactions

- Drag a card up or down to reorder it in its lane (Alt+↑/↓ from the keyboard).
- Drag a card's right-edge dot onto a card in the next lane to connect them.
- Click the dot to add a new linked card in the next lane.
- Hover a card to trace its chain. Click a connector to remove it.

The map is saved in this browser's localStorage.
