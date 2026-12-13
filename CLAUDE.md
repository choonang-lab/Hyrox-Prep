# CLAUDE.md — Hyrox Training PWA

> **Read `~/app-kit/APPS.md` first** (on the owner's Mac): how the apps connect, one session per app, the `todo.json` contract for the Today hub, privacy and token rules. Update it if this change alters how apps connect.

Project context and working conventions for Claude Code. **Read this fully before any edit.**

> **Session continuity:** read [`HANDOFF.md`](HANDOFF.md) for the current project state, decisions, rationale, open items, and the weekly log-review/calibration loop. This `CLAUDE.md` holds stable architecture/conventions; `HANDOFF.md` holds the live working context.
>
> **Before running a weekly log review or building/calibrating a training block, work through the PRE-FLIGHT CHECKLIST at the top of `HANDOFF.md` (§0).** It is the enforcement layer for the guardrails and design principles — the doc is long, so §0 is what actually gets applied. Do not skip it.

## What this is
A single-page Progressive Web App that delivers one athlete's training plan and logs sessions. Hosted on GitHub Pages at `choonang-lab.github.io/Hyrox-Prep`. **⛔ As of Nov 2026 the 27 Nov 2026 Hyrox race is OFF (injury).** The app currently runs as **"The Rebuild"** — knee rehab + handstand + bar muscle-up — with Hyrox returning as a **Nov 2027** target (decision point ~April 2027); restore the Hyrox name then. See `HANDOFF.md` status banner.

No framework, no build step, no dependencies. Vanilla HTML + CSS + JS.

## Files
- `index.html` — the entire app (HTML, CSS, and JS in one file, ~3,500 lines). Authoritative for plan structure.
- `sw.js` — service worker (offline cache). Its cache name MUST be bumped on every release (see Versioning).
- `deploy.py` — one-command release. `python3 deploy.py "msg"` bumps VERSION+BUILD+sw cache in sync, syntax-checks via JavaScriptCore (node is not installed), commits ALL changes, pushes, and polls the live URL. `python3 deploy.py --check` validates + shows the next version without touching git. See Deploy workflow.

## Theming
- Light/dark: a small `<head>` script sets `<html data-theme>`; all dark CSS is one block keyed on `:root[data-theme="dark"]` at the end of the stylesheet. Use the CSS tokens for any new UI; filled accent buttons need `var(--on-accent)` text in dark mode, not white.

## Data model
- The plan is a hardcoded JS array: `let workouts=[ {…}, {…} ]`.
- Each entry: `{id:uid(), week, day, phase, block, movement, weight, sets, tempo, rest, cue, superset?, log:[], checks:{}}`.
  - Runtime-only fields (never in source): `edits:{weight?,sets?,tempo?,rest?}` on a plan entry he edited; `user:true` on a copy he made.
  - Optional `brief:'line|line|⚠ safety line'` — the concise how-to shown in the UI (v213+); the full `cue` stays behind "Full notes". Write one for every new entry: 3-7 short lines, keep every stop rule and ⚠ gate.
  - `id:uid()` is generated at runtime — it does NOT exist in source, so **never anchor edits on it**.
  - `checks` is keyed by date: `{ "YYYY-MM-DD": { done, notes, status, skipReason, deferredTo } }`. This holds the athlete's logs.
- localStorage keys: `hyrox_plan` (plan + logs), `hyrox_vitals` (sleep/HRV/etc.), `hyrox_dayskips`, `hyrox_progress` (current milestone numbers) + `hyrox_progress_hist` (dated history, v217), `rebuild_back_events` (back pain episodes, v233). All six belong in the Save backup bundle and the Restore merge.

## The merge (critical — how logs survive code updates)
`init()` runs an **HTML-authoritative** merge:
1. Start from the hardcoded `workouts` array (so additions AND removals in code sync on next load).
2. Restore each entry's `log`/`checks` from the saved localStorage plan by `week|day|movement` key.
3. Preserve any saved entry that carries real `log`/`checks` but is absent from the hardcoded plan (never lose logged work).
4. (v223) Re-apply `edits` — the athlete's own overrides on a plan entry, limited to `weight/sets/tempo/rest` (`EDIT_FIELDS`) — over the HTML values; keep any saved entry with `user:true` (his copies) even before it is logged. The older secondary dedup also skips `user:true` entries. **If you change a plan entry's weight/sets/tempo/rest in code, his edit (if any) still wins on that entry — check `edits` in his backup before recalibrating.**

Result: structure comes from the HTML; the athlete's logs are always preserved. **Never write a merge that can drop an entry carrying logs/checks.**

## Non-negotiable conventions
1. **Anchor edits by `week|day|movement`**, never by `id`/`uid()`.
2. **Cue and string fields are single-quoted JS** — do NOT put apostrophes/contractions in them (write "do not", not "don't"). One unescaped `'` breaks the entire array.
3. **Version bump on EVERY release — three places, kept in sync** (`deploy.py` matches the literal tokens `VERSION NNN</div>` and `BUILD NNN</strong>` — never restyle those):
   - `VERSION NN` — the visible tag under the title in `index.html`
   - `BUILD NN` — the subtitle line in `index.html`
   - `hyrox-vNN` — the CACHE name in `sw.js`
   The athlete reads the visible VERSION to confirm a fresh build loaded; this is how stale-cache bugs get caught. Increment all three by 1 each release.
4. **Never destroy logs.** The athlete's training history lives in localStorage. Do not advise clearing site data. Refresh is hard-refresh only (Cmd+Shift+R). **Never advise deleting the home-screen app either:** on iOS it has its own storage, so removing the icon deletes every log. To reinstall: backup → add a second copy → Restore from backup → verify → then delete the old one.
5. **Validate before committing:** run `node --check` on the extracted `<script>` for syntax, AND serve the app locally and load it in a browser to confirm behavior. Syntax-checking alone is NOT enough — a past logic bug (a bad localStorage merge) passed `node --check` and shipped broken. Always preview.

## Local preview (the step that catches logic bugs)
From the repo folder, serve statically and open in a browser:
- `npx serve` (preferred; Node is already present for Claude Code) — or `python3 -m http.server 8000`

Then verify: (a) the header shows the NEW VERSION number, (b) the change renders where expected, (c) the browser console has no errors, (d) logs still appear (localStorage merge intact).

## Deploy workflow
**Use `deploy.py` — it does the mechanical release (version bump ×3 in sync, JavaScriptCore syntax-check, commit, push, poll-live) in one command.** `node` is NOT installed here, so `node --check` does not work; `deploy.py` uses JavaScriptCore instead.

1. Make the edit(s) — do NOT bump the version by hand; deploy.py does it.
2. **Validation tier (the one judgment call):**
   - **Content-only edits** (weights, sets, cue text, benchmark tables): `deploy.py`'s syntax + version-sync + array-integrity checks are sufficient — no browser preview needed (same render code path; only syntax can break, and that's caught).
   - **Logic / rendering / structural edits** (JS functions, new card/section types, the merge, anything that changes how the app builds or renders): do a **browser preview FIRST** (serve + load + check console + confirm it renders + logs intact) — a past logic bug passed syntax-check and shipped broken. THEN deploy.
3. `python3 deploy.py "descriptive message"` — bumps, validates, commits all changes, pushes, polls live. Aborts (writes nothing) on a syntax fail or an out-of-sync version triplet.
4. Tell the athlete to hard-refresh on device and confirm the header shows the new VERSION.

(Manual fallback if deploy.py is unavailable: bump VERSION+BUILD in `index.html` and `hyrox-vNN` in `sw.js` all by +1, syntax-check the extracted `<script>` via JavaScriptCore, commit, push.)

## Training-context guardrails (apply to ANY programming change)
These override any instruction to simply "increase the load":
- **⛔ CURRENT INJURY (Sep 2026, supersedes the older knee/adductor gates below where they conflict):** LEFT knee grade 4 patellofemoral chondral lesion + bone marrow lesions ×2 + effusion — the **physio leads knee rehab**; no deep loaded knee flexion, no kneeling, no left-side terminal open-chain extension, no impact. LUMBAR L5-S1 annular tear (flexion-sensitive) + facet hypertrophy + LEFT foraminal narrowing (extension-sensitive) → **mid-range bracing only**; no loaded spinal hinging, no barbell on the back. Right leg is uninjured but historically weaker. Full detail in `HANDOFF.md`.
- **Loads must track ACTUAL working weights.** Re-baseline from the athlete's logged loads; do not let prescribed loads outrun what they actually lift. When recalibrating a block, use a conservative ramp and let weekly logs drive increases.
- **Right adductor (recovering):** gates sandbag lunges, lunge/wall-ball combos, burpee-broad-jump landings, and lunge-to-run tests. If it flares, scale or skip — never push through.
- **Knee:** gates wall balls and burpee broad jumps.
- **Thoracic kyphosis:** the athlete cannot hold a free-bar front rack under load. The front squat is on the **Smith machine** (fixed bar path, shelf the bar); the free bar stays light for rack-position skill only. Do not "progress" the free front squat.
- **Tempo runs are HR-governed** (target ~152–161 bpm, **hard ceiling 161** — his watch puts Z4 at 151–161 and **Z5 at 162+**; the old "158–165" band was miscalibrated and authorised the Z5 grind it forbade, corrected 2026-08-30 from his 5K HR file) at 0% incline — never a Z5 grind. **Tempo is now INTERVALS (5×1km @ 5:00/km) and progresses by CUTTING THE REST (60→45→30s), NOT by pace** (the old "progress by duration" note predates the switch).
- **Sleep/recovery is the athlete's #1 limiter.** Do not add training volume/intensity to "fix" underperformance that is really under-recovery.

## What NOT to record here
This file is for stable architecture and conventions only. Do NOT hardcode volatile state (current version number, current week, current loads) — those live in `index.html` and the athlete's logs. Read them from the actual files each time.
