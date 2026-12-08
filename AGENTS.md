# Project Agent Entry

Do not send optional commentary.

## P1/P2 Cross-Device Handoff

`main` is the shared, publishable source of truth for P1 and P2. Before any
cross-device code work, read `docs/codex/PROJECT-STATUS.md` after pulling the
latest `main`.

- P1 and P2 may directly commit and push `main` only for serialized work: never
  edit the same branch from both computers at the same time.
- At the end of a work session, run the relevant checks, update the active
  handoff in `PROJECT-STATUS.md`, then commit and push both the code and status.
- Commit messages are the detailed immutable history; the status file is only a
  short current-state and next-step summary.
- Dedicated module worktrees remain isolated: they do not push or merge. Their
  coordinator reviews and integrates them into `main` before publishing.

## Testing and release handoff

- Run one local entry point from the repository root: `node tests/run.js <qimen|bazi|liuyao|ziwei|daily|shared|smoke>`. Choose the changed module. Use `shared` for common dependencies and `smoke` for cross-module changes. Add `--browser` when browser behavior needs checking. It uses the local preview and Playwright settings (`BASE_URL`, `PW_CHANNEL=msedge`, `PLAYWRIGHT_PATH`). A skipped check does not count as a pass.
- Reuse acceptance results when the exact files being published have already passed the applicable checks. For a commit/push-only handoff, verify Git status, the staged paths, and the pushed commit. Where deployment verification is requested, check the deployment for that commit. Rerun only affected checks when a covered file has changed, the evidence cannot be tied to the staged contents, or the user explicitly requests a rerun.
- Extend the tests for the affected module under `tests/`. Keep the two root compatibility commands for README. Routine work does not read or run `tests/archive/`. Open an archived script only when the task calls for historical validation or to repair its paths. Do not run the 3,300-year scan without explicit authorization.
- Keep successful check output to one line. Inspect the relevant error and rerun the affected group only when needed.

Before changing Bazi code, read `docs/codex/bazi-module-guide.md`, then read only
the document for the module assigned to this worktree:

- AI analysis: `docs/codex/modules/ai.md`
- Pattern and useful elements: `docs/codex/modules/pattern.md`
- Luck cycles, years, and months: `docs/codex/modules/luck.md`
- Bazi UI and responsive layout: `docs/codex/modules/ui.md`

Do not scan the whole repository when the module guide names the relevant files
and search anchors. The coordinator window reviews, integrates, verifies, and
publishes module-worktree changes.
