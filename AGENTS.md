# Takeoff — house rules for agents

Takeoff is a single-page scenario model. These rules apply to anyone changing it, human or agent.

## Stack
- Plain HTML, CSS and JavaScript. `index.html` holds the markup and all CSS, `game.js` is the UI (one IIFE), `sim.js` is the model (exported as `module.exports` and `window.SIM`).
- No build step, no bundler, no framework, no new dependencies. The site must work when served as static files.

## The model is fixed unless Andrew says otherwise
- `sim.js` is the source of every number in the game. Do not edit it as a side effect of UI or copy work.
- Before and after any change, run the odds check. It must print `ODDS_OK`:
  `node tests/odds.js --check tests/baseline.json`
- If a change to `sim.js` is approved, rewrite the baseline in the same change (`node tests/odds.js --write tests/baseline.json`) and say in NOTES.md what moved and why.
- Copy that states a number (rates, thresholds, costs, odds) must match `sim.js`. If the two disagree, fix the copy, or flag it. Do not change the model to fit the copy.

## Explainers
- Every panel heading and every status-bar readout has an explainer (`data-term`) with an entry in `TERMS` in `game.js`. Check with:
  `node tests/terms.js`
- An entry has a plain one-line definition (`b`). It may also have `can` ("You can"), `good`, `moves` ("Moves it"), `open` (open questions, both sides) and `now()` (the live value).

## Markup
- Keep every element id. Move nodes if a layout needs it; do not rename or remove ids. `game.js`, the tests and saved state depend on them.
- The phone layout switches sections with `body[data-tab]` and `[data-sec]`. Hire, compute and datacenter live in the bottom dock on phones. Keep the dock working.

## Baseline that must not regress
- Touch targets at least 44px on touch screens.
- No text under 12px on phones.
- WCAG AA contrast.
- Overlays take focus, keep Tab inside, give focus back on close. Escape closes them.
- Reduced motion turns animation off.
- No horizontal overflow at 320px wide, in any tab or state.

## URL switches
- `?nocoach` skips the tutorial, `?noland` skips the landing page, and `?dev=1` adds the 50× and 200× speeds and dev hooks. All three also skip the first-visit tour.
- `?seed=N` fixes the run.

## Copy
- Quiet, specific and plain. Say what the thing is and what the player can do. No hype, no exclamation marks, no startup voice.
- Contested ideas (AGI, takeoff speed, loss of control, existential risk) are framed as open questions, with both sides. The model takes positions; the copy says so.

## Tests
Run from `site/`:
- `node tests/odds.js --check tests/baseline.json`: every strategy run matches the baseline (about 8 seconds).
- `node tests/terms.js`: explainer coverage.

The browser audits live next door in `../airace-test` (Playwright, not part of the site). Serve `site/` on a free port first, for example `python3 -m http.server 8960 --directory site`, then:
- `cd ../airace-test && BASE=http://localhost:8960/ ./audit-all.sh /tmp/audit-out`: 29 viewports, the 30-device matrix and the accessibility pass (`a11y-v182.js`). It must end with `V182_OK` and `EXIT 0`. It takes about 15 minutes; `SKIP182=1` runs only the 29 viewports.
- `BASE=http://localhost:8960/ node v19-verify.js`: tour, levers, decision cards, explainers and a full run at 5 sizes.

Stop any server you started.

## Shipping
- Never deploy to Vercel directly.
- Changes ship by pushing to `acoomes/takeoff` main, and only after Andrew has approved the build.
- Add a dated entry at the top of NOTES.md for every version, and back up the site before a large change.
- Do not edit README or LICENSE without asking.
