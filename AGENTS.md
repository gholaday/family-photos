# Working on Family Photos

A private photo archive for the family NAS (Asustor AS5304T: Celeron J4105, 4–8 GB RAM). Next.js in one Docker container. Keep it small, simple and low-maintenance.

- The photo library is read-only to the app except for web uploads, which go into the `<year>/<month>/` folders, and deletes, which only move files into the recycle folder (`.recycle/`, same paths) so they can be put back. Never erase or rewrite library files.
- The index (`data/index.db`) and thumbnails are a cache: anything in them must be rebuildable from the library.
- Use pnpm. Run locally with `pnpm dev`; test files go in the git-ignored `library/` folder.
- The NAS is slow: no full-file hashing, keep background work at low priority, and check new heavy work with tens of thousands of files in mind.
- Unit tests only for key logic (parsing, pairing, ordering). Check changes by running the app.
- Same layout on phone and desktop: actions as visible icons at the top right, minimal text.
- Keep README.md in step with changes.
- Commit only when asked. Never commit passwords or Apple IDs.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
