# AGENTS.local

Project rules for this DSH plugin bundle.
This file supplements [AGENTS.md](AGENTS.md) and takes precedence where the two conflict.
Inside `default-workspace`, shared plugin development, UI, Atlas, and release rules live
in the workspace root's `AGENTS.local.md` and `.agents/skills/`; keep only rules specific to this bundle here.

## Scope

This bundle expands the right sidebar in the mode saved on its detail page,
and moves keyboard focus into the active page on every opening.
DSH exposes no presentation setter, so the client reads and drives a few internals;
[docs/README.md](docs/README.md) records the expansion mechanism, focus targets, and verification.

## Documentation and locales

- Keep `README.md` (English) and `README.zh.md` (Chinese) for users; read [DESIGN.md](DESIGN.md)
  before changing product behavior, and index implementation notes and verification records
  in [docs/README.md](docs/README.md).
- Maintain all eight locales (`en`, `zh`, `ja`, `de`, `es`, `fr`, `pt`, `ru`) together
  across `locale/*.json` and runtime labels.
- Keep the plugin page to a short `meta.description` plus one image and a guide link in `docs/DETAIL.md` (English)
  and `docs/DETAIL.zh.md` (Chinese); other locales fall back to English.
- Write design and development documents in Chinese.
- Screenshots are defined in `scripts/shots.mts`; refresh them with `npx @miorin/dsh-plugin-shots --write`.

## Structure and boundaries

- Keep this bundle independently installable and toggleable,
  using supported DSH plugin APIs only (do not modify DSH or patch its internals).
  Keep the factory side-effect-free and release resources in `apply` via `ctx.effect` or `ctx.on`.
- Source lives under `src/` (`host/`, `client/`, `lib/`); `index.js`, `client.js`,
  `lib/`, and compiled `scripts/*.mjs` are build outputs ignored by Git.
- Read the header of [src/client/index.ts](src/client/index.ts) before changing the client,
  and update it when a DSH-internal dependency or its fallback changes.
- An open panel belongs to the user: preset fullscreen only while collapsed,
  and keep a manual switch to split view until the panel closes.
  Confirm the product requirement before forcing fullscreen on an open panel.
- Change the presentation only through the store’s own `setMode` action, which preserves undo history and persistence;
  never write `localStorage` directly.
- Open from the header button only through the controller’s native `toggleExpanded`;
  do not simulate clicks or write the store’s expanded state.
- Do not dispatch an action inside a store notification.
  Queue the preset action in a microtask, which still runs before the next paint.
- Never take focus from a page that already has it.
- Fail safe on DSH internals: when `ctx.sidebarRight.adopted` is not a Map, the store lacks `actions.setMode`,
  or the snapshot lacks fields, skip the wrapper, keep DSH’s behavior, and log one `console.warn`.

## Build, check, and format

- Run `pnpm install --frozen-lockfile` on checkout.
  Run `npm test`, `npm run check`, and `npm pack --dry-run --json` to verify.
- After a DSH upgrade, run `node scripts/sync-types.mjs` to repin the type packages and then `npm run check`;
  confirm in the running UI the first opening, closing and reopening, and switching to split view while open.
  Use the terminal, version control, and a scrolling file preview to confirm that the keyboard acts on the page content.
- Format edited Markdown with `docs/scripts/reflow md <path>`, and run `prek install` once
  after cloning, because Git does not copy hooks (in the DSH sandbox,
  commit with `PREK_HOME="${TMPDIR:?}/prek-dsh" git commit -m "..."`).
