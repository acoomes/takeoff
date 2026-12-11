# Takeoff — notes (v21)

Interventions. Phase 2 of Andrew's Dec 9 roadmap, built on v20. The race is no longer only between labs: neighbors, councils, regulators and treaties push back, and the game shows where. Backup of v20 is `airace-v20-backup`. `sim.js`, `game.js`, `index.html` and `tests/baseline.json` changed. All 220 v20 ids are kept; the 16 new ids belong to the siting row, the policy board and the Interventions legend entry. The v20 viewport lock, Your lab at the top-left, the deduped desktop Cash and the single phone tab bar are unchanged. None of the new mechanics draws from the seeded random generator, so runs stay deterministic.

- **Siting, in the Power lever.** A row under the power bar with Suburban, Rural and Clean. Suburban corridor: about a third faster to build, 10% cheaper, 12 local friction a site. Rural: the standard build, 7 friction. Clean power, co-located: half again as slow, 30% dearer, 2 friction. Sites abroad add half the friction.
- **Local acceptance.** 100 minus local friction, shown beside the siting choice. Friction recovers about a point a month. Above 30 friction, sentiment drifts down and regulation up. At 35 a local hearing arrives; at 70 local officials pause new permits for 8 months and sites under way slip 3 months. While a moratorium holds, Build datacenter is off. This replaces the old rule that datacenters never moved sentiment or regulation.
- **Local hearing.** One of three, by place: County zoning hearing (suburban), Water and annexation vote (rural), Grid connection review (clean co-located or abroad). Options: negotiate a scaled-back permit (local friction −18, sites slip 3 months), concede with closed-loop cooling and a community fund (costs 0.3 of a site, friction −30, sentiment +2, later sites add 30% less friction), or push through with state preemption (costs 0.2 of capability-scaled earnings, friction +12, sentiment −3, and can trigger a moratorium).
- **Policy board, in the Policy tab.** Five named measures with live status (proposed, in committee at 35 support, enacted at 100, or stalled): compute reporting threshold, grid and water siting standards, mandatory pre-deployment safety evals, incident disclosure and whistleblower protections, frontier training cap. The card shows support, trend, the regulation level at which a measure passes, what it does, and who is for and against. Back binding rules adds 30 support to the measure in focus; lobby takes 40 away. Both buttons work as before. The full list sits in a collapsed "All measures" drawer so the desktop stays on one screen.
- **Outside interventions on the chart.** Enacted measures, hearings, moratoria, summits, treaties and collapses each leave a small cyan mark on the time axis with a faint dotted rule. The legend gains "Interventions", and the hover or tap readout names the one nearest the pointer.
- **Where you have a say.** A short, nonpartisan section at the end of the debrief: local hearings, public comment periods, representatives, schools and workplaces, voting. It names no party and no bill, and counts the outside interventions in that run. How this model works lists the siting cases below with sources.

## Real cases behind the siting mechanics

- **Prince William County, Virginia (Digital Gateway).** December 2023: the county board rezoned about 2,100 acres beside Manassas National Battlefield Park for up to 37 data center buildings, 4–3, after a meeting of about 27 hours. August 2025: a circuit judge voided the rezoning over public-notice defects; the Court of Appeals affirmed on March 31, 2026, and the county declined to appeal on April 14, 2026. QTS withdrew on July 2, 2026. Virginia Business, Jul 2026: https://virginiabusiness.com/prince-william-digital-gateway-data-center-project-officially-dies/
- **Chandler, Arizona.** Ordinance 5033, adopted unanimously in December 2022 and in effect from January 2023: data centers only in planned-development zoning, with a noise baseline study, noise no louder than that baseline, five years of annual noise studies, limits on generator testing and neighborhood meetings. City of Chandler: https://www.chandleraz.gov/news-center/chandlers-data-center-ordinance-now-effect
- **Tucson and Pima County, Arizona (Project Blue).** June 2025: the county agreed to sell 290 acres, 3–2. August 6, 2025: the Tucson council voted 7–0 to end annexation and development-agreement talks, and to draft rules for large water users and data center zoning. Tucson Sentinel, Aug 2025: https://www.tucsonsentinel.com/local/report/080625_project_blue/
- **Zeewolde, the Netherlands (Meta).** The town approved zoning for a 200 MW campus on farmland in December 2021. The Senate passed a motion in March 2022 and Meta paused; the government declined to sell the land, and Meta cancelled in July 2022. The government had paused new hyperscale data centers in February 2022. DCD, Jul 2022: https://www.datacenterdynamics.com/en/news/facebook-parent-meta-officially-kills-zeewolde-data-center-after-pushback-in-the-netherlands/
- **Ireland.** Data centers used 21% of metered electricity in 2023 and 23% in 2025 (CSO: https://www.cso.ie/en/releasesandpublications/ep/p-dcmec/datacentresmeteredelectricityconsumption2025/data/). EirGrid has treated the Dublin area as constrained for new data center connections since 2022 (https://cms.eirgrid.ie/sites/default/files/publications/Data-Centre-Constrained-Area-Overview-May-2026.pdf). Since December 2025 new sites must bring matching generation or storage.

## Odds, good endings (flourish + treaty)

| Strategy | v20 seeds 1–40 | v21 seeds 1–40 | v20 seeds 1000–1039 | v21 seeds 1000–1039 | Band |
|---|---|---|---|---|---|
| race | 0% | 0% | 0% | 0% | 0% |
| safety | 30% | 25% | 30% | 28% | 20–40% |
| treaty | 33% | 38% | 40% | 45% | 30–50% |
| balanced | 10% | 13% | 8% | 8% | — |
| steady | 5% | 10% | 3% | 3% | — |
| random | 30% | 35% | 30% | 40% | — |
| idle | 3% | 8% | 3% | 0% | — |

Tuning: compute reporting first slowed rival labs, which pulled treaty down to 28% on seeds 1–40; it now adds 5 points to treaty odds and 2 to long-run regulation instead. Local friction first pulled sentiment down from 25; the v20 check's late state (seed 1002, balanced) then ended in misuse before takeoff, so the effect now starts above 30 friction. All 13 endings are reachable and deterministic (`reach-v21.js`).

# Takeoff — notes (v20)

Fit the screen. Andrew, Dec 10: the game should sit inside the viewport instead of asking the player to scroll, especially on desktop, and it should be easier to find what you need. Backup is `airace-v19-final-backup`. `sim.js` is byte-identical to v18.3 and the odds are unchanged; only `index.html` and `game.js` changed. No ids were removed; the new ones are for the lever switcher, the World tabs and the counts.

- **Desktop is one screen.** At 1200px wide and 650px tall or more, the page no longer scrolls, at any point in a run. At 1280×800 a mid-game page used to be about 2.7 screens tall and a late one about 4.2; now it is one. Each column scrolls on its own when it has to.
- **Top bar.** Brand, era track, inbox count, date and controls sit on one row, and the status readouts on a second (Capability, Alignment, Gap and Control; Cash lives in Your lab on desktop, so it isn't shown twice, and clicking the figure still opens its explainer), with "Approaching ending" as a small chip at the end of that row. The whole bar is about 96px. The news ticker is one 32px line; click it to expand, Escape closes it.
- **Left column.** Your lab is the first panel, always in view and never clipped: cash, net per month and the Boosts line. Below it come Takeoff (once it starts) and Your levers. Staff, Compute, Power and the research split stay in the levers, which keep at least 150px even during takeoff at 1280×800 and scroll inside themselves. Deployment, Policy and Treaty share one slot with a three-way switch that shows each one's current setting (Standard, rules 2, summit set). Deployment and Treaty appear in the switch when the game offers them, and the first time each appears it is selected. In takeoff, the containment tools stay up front, and the gap, test and slowdown detail sits in a "Gap, test and what slows the slide" drawer. On windows shorter than 860px, Your lab drops its small flags line and the income breakdown under the monthly figure, and the containment note runs on one line; the explainers still carry the detail.
- **Center column.** The chart fills whatever height is left. Under it, Impact, Rivals, Labor and Agents are tabs in one World panel instead of four stacked panels. Agents appears when the game turns it on.
- **Right column.** Inbox takes up to about 55% and scrolls inside itself. Programs takes the rest, lists the ones you can fund first, and says how many ("3 you can fund").
- **Cards float.** The tutorial card, the briefing and the tour callout float next to what they point at, with a caret, instead of pushing the page down.
- **Phones.** Cash stays in the top bar on every tab, so Your lab stays under the levers on the Lab tab, not above them. The Lab dock is gone, so there is one 56px tab bar. Hire, Add compute and Datacenter are back in their lever rows. The Inbox tab shows "1 · 4 mo" (items and months to the nearest deadline, red at a month or less); Programs shows "2 ✓" when something can be funded. The lever switch starts folded on phones; tap a segment to open it, tap again to fold. The top bar is slimmer. Before takeoff, the Lab tab fits in about one screen (about 580px of content early, 720px mid at 390×844). World is the chart, then chips: News, Impact, Rivals, Labor, Agents. Tutorial cards sit just above the tab bar, and step 4 still never locks the tabs.
- **Tablets and short desktops** keep the v19 page layout (and Cash in the top bar) with the new switcher, World tabs and Programs order.

**Checks.** A new `airace-test/v20-verify.js` measures page height at 1280×800, 1440×900 and 1920×1080 in early, mid and late game, and checks the top bar, ticker, switcher, World tabs, Programs order and count, floating cards, the tour, phone badges, the single tab bar and overflow at 320px. It also checks that Your lab is first in the left column and unclipped, that the levers keep their room, that desktop has no second Cash cell and phones and tablets keep it. It also plays two full runs. The accessibility pass (axe, keyboard and focus traps on 8 devices) is clean. Its parity check now counts a folded switcher group or a World tab one tap away as reachable, the same way it already treats a closed `<details>`. The older 29-viewport audit and the v19 Playwright pass look for the phone dock, which no longer exists. `tests/odds.js --check` and `tests/terms.js` pass.

# Takeoff — notes (v19)

Know what you can touch. From the Dec 9 brief: players couldn't tell which parts of the screen they control and which only report, and the explainers didn't say what to do. Backup is `airace-v183-backup`. `sim.js` is byte-identical to v18.3 and the odds are unchanged; only `index.html` and `game.js` changed, plus new `tests/` and `AGENTS.md`.

- **Explainers on everything.** Every panel heading and every status-bar readout has a small info control that opens its explainer. On a mouse, hovering for 300ms opens it, and moving away closes it. A click pins it open, and a second click or Escape closes it. Tap and keyboard (Enter or Space) work as before. Explainers now read: what it is, then **You can** (what the player can do about it), **Good** and **Moves it**, then any open question and the live value. `TERMS` has 36 entries and every number in them was checked against `sim.js`. The power entry says plainly that building a datacenter does not itself change sentiment or regulation; only the energy choices do.
- **Your levers.** A new first panel on the left (first on the Lab tab on phones) holds everything the player can change: Staff (hire, let staff go), Compute (add, release), Power (build datacenter), Research split (slider, Hold), Deployment, Policy (advocate, lobby) and, once offered, Treaty. Your lab is now a readout: cash, runway, alignment detail and boosts. No ids changed; the nodes moved. On phones, hire, compute and datacenter stay in the bottom dock, and a line in Staff says so.
- **Act and Watch.** Panels you act in (Your levers, Inbox, Programs) carry an "Act" label and a thin blue left edge. Panels that only report (Your lab, Takeoff, the chart, Impact, The race, News, Work automated, Agents at work) carry "Watch". Containment controls take the lever style.
- **Your call.** Decision cards in the inbox are amber with a "Your call" kicker and the time left: "4 months left, then the board decides". News and briefings keep the plain style.
- **First-visit tour.** Four short steps on the first new run: Your levers, the chart, the inbox, the gap. On phones each step switches to the right tab. The callout sits in the page just above what it points at, so it never covers it, and the game is paused while it is open. Next, Skip tour and Escape all work, and the menu has "Show the tour again". `?nocoach`, `?noland` and `?dev=1` skip it.
- **Terms you'll hear.** The landing page has a row of five terms: AGI, ASI, RSI, X-risk and Loss of control. Each opens a plain definition with the open questions on both sides, framed as a debate, not a forecast. In the game, the first places these appear are dotted links: the AGI and ASI steps of the era track, the self-improvement line under the split, and the takeoff lead line.
- **Tests in the repo.** `tests/odds.js` plays the strategy policies against `sim.js` and compares every run's ending with `tests/baseline.json` (`--check`, `--write`). `tests/terms.js` checks that every `data-term` has an explainer and every panel heading and readout has one. Neither needs anything but Node. `AGENTS.md` sets the house rules.

**Phone tutorial tab lock (fixed Dec 10).** On phones, tutorial step 4 (Fund a program) kept switching back to the Programs tab. `renderCoach()` runs on every frame, and it called `showTab()` every time, so tapping Lab, World or Inbox was undone on the next frame. If Capability was still under 0.2 and no program could be funded yet, the player was stuck there unless they skipped the tutorial. Now the tab switches once when a tutorial step starts (tracked in `coachTabStep`), and after that the player can move between tabs freely. The tutorial card sits above the columns, outside any tab, so it stays visible on every tab. The next step switches once to its own tab, as before. The first-visit tour doesn't have this problem: it only changes tabs on Next, and the game is paused while it is open.

**Copy that didn't match the model.** Fixed in the explainers: security (a stolen model brings the Bloc program, not every rival, close to you), control (the safety measures add to control while they are in place, and it drops again if they are removed), program costs (fixed per program; only the treaty cost rises with tries), the safety record (it adds to grants; the old claim that safety work spreads to rivals is not in the model), and the treaty's full terms (other commercial labs slow to about 5%, not 6%, and an unverified Bloc that misses the cap grows at about 45%). Left as is because the text lives in `sim.js`: the Control briefing says nothing reverses the slide, though removing a safety measure lowers control and adding one raises it.

**Result.** The 29-viewport audit, the 30-device matrix and the accessibility pass (8 devices) are clean, with zero console errors. `tests/odds.js --check` passes, and `strat.js` at 40 seeds matches v18.3: race 0% good (33 extinction, 2 escape, 4 backlash), safety 30%, balanced 8%, treaty 40%, steady 3%, random 30%, idle 3%. A new Playwright pass at 320, 390, 768, 1440 and 1920 checked the tour, every lever, the decision cards, hover, click, tap and keyboard explainers, the landing terms and overflow on every tab (223 checks). Two runs, one on a phone and one on a desktop, played through the UI to an ending with zero console errors.

**Left alone on purpose.** Players who finished the tutorial before v19 don't get the tour automatically; it's in the menu. The Gated readout has no explainer of its own because tapping it opens Programs; the Capability explainer covers the stall.

**Second pass (Dec 10).** Andrew: right direction, needs tweaking and optimization. Same rules: `sim.js` byte-identical, odds unchanged, no ids removed.
- **Explainer controls are quieter.** The "i" is smaller and dimmer at rest, a shade brighter when you hover its panel, and crisp on hover, focus or when open. In lever groups it sits right after the label instead of floating to the edge.
- **Hover is smoother.** 300ms from cold; once an explainer is open (or closed in the last 400ms), the next one under the pointer opens after 90ms, so reading across a row doesn't stall. A fast sweep opens nothing, and moving onto another trigger no longer keeps the previous explainer alive.
- **Explainer copy is tighter.** The "You can" lines for cash, capability, alignment, gap, levers, researchers, compute, split, deployment, inbox and programs are shorter, and the Your lab and Your levers definitions lost their repetition. No numbers changed. The takeoff panel's two opening lines, which both said progress now compounds, are merged.
- **Your levers is denser.** Each lever group is one row: the label and value on the left ("400 researchers"), the action on the right. The redundant "Researchers" and "Owned" labels are gone. Let staff go and Release compute are quiet dashed buttons, since they only appear when money is tight. On phones with the dock, Staff and Compute sit side by side, with one line under them saying hiring and compute are in the bar below. The per-button blue edges are gone; only the panel keeps its edge. Containment tools in the takeoff panel use the same button style as the levers.
- **Act and Watch are calmer.** Act panels sit a shade lighter, and Act is a thin outlined label with no fill. Watch panels sit a shade darker, and Watch is plain text after a thin divider, not a badge.
- **Your call cards.** "Your call" sits above the time left, in the body font instead of monospace. The countdown bar is amber on an amber track. Options get an amber hover and focus ring, and the board default is marked in amber.
- **Tour.** The callout has a caret pointing at its target (up at the gap readout, down at panels), progress dots, and a filled Next button. The target's outline is brighter, and the gap cell gets a faint tint. Step copy is shorter, and the gap step says "white mark", matching the explainer.
- **Terms you'll hear.** On the landing page, the label and five terms share one line on desktop, with lighter outlined chips. The extra note line is gone. The same row is in the menu, above the notes search, and its explainers open above the menu. The first Escape closes the explainer and the second closes the menu. This fixes the short phone-landscape gap: the era track is hidden there, so AGI and ASI were unreachable in the game. In-game dotted terms use a text underline that brightens on hover.
- **Less work per frame.** The researcher and compute counts, the decision countdown, the cut rows and the treaty group skip writes when nothing changed (a paused game makes no DOM writes to them). The v19 CSS is consolidated into one block, with duplicate phone media queries merged.

# Takeoff — notes (v18.3)

Capability gates are now obvious. Andrew played as Big Tech and was "capped at 6.0 without a clear reason". The cap is the gate in `sim.js` (`GATES`: 2, 4, 6 and 8, each needing the gpu, transformer, agentic or autoresearch breakthrough). Before this, the only explanation was one small line under the chart. Backup is `airace-v182-backup`. `sim.js` is unchanged (byte-identical to v18.2); the odds are unchanged.

- **News line, once per gate.** When capability first reaches a gate and the breakthrough is not owned, one news line is added: "Capability has stalled at 6.0. It won't grow until you fund Tool use and long-horizon RL." (The gate value and breakthrough name follow the gate.) It goes through the sim's `pushNews`, but the check lives in `game.js` and remembers which gates it has announced in the UI state (`ui.gateNews`), so it is once per gate per run, including after a reload. It does not call `rand()` and touches no state the strategy odds depend on. It has no tone, so it makes no sound.
- **"Gated" indicator in the status bar.** While gated, a compact cell with a small lock and the word "Gated" sits directly after Capability. It is a button, at least 44 by 44px, with an aria-label such as "Gated at 6.0. Capability won't grow until you fund Tool use and long-horizon RL. Opens Programs." Tapping it switches to the Programs tab on phones (desktop shows it anyway) and scrolls the gating breakthrough card into view, with a brief outline pulse (off with reduced motion). It disappears once the breakthrough is funded. Checked at 320 wide in WebKit and Chromium: no horizontal overflow, and the status bar wraps as before.
- **Gating project card.** While gated, the breakthrough card that lifts the gate gets a subtle accent border (#46566a) on the #10151b surface and a tag "Unlocks growth past 6.0". If the player cannot afford it, a line under the tag says how much more is needed, e.g. "Needs $158M more".
- **Consistent wording.** The line under the chart now uses the same sentence as the news line, instead of "Capability is gated until you fund …". No other player-facing text mentions a gate. Nothing was added to the finale or the debrief.

**Result.** The 29-viewport audit, the 30-device matrix and the accessibility pass (8 devices) are all clean, with zero console errors. `strat.js` at 40 seeds matches v18.2: race 0% good (33 extinction, 2 escape, 4 backlash), safety 30%, balanced 8%, treaty 40%, steady 3%, random 30%, idle 3%. A WebKit play-test at 390 as Big Tech reached the 6.0 gate: the news line, the Gated indicator and the highlighted card all appeared, tapping the indicator opened Programs and scrolled to the card, and funding the breakthrough cleared all three.

# Takeoff — notes (v18.2)

A mobile and accessibility pass, from Andrew's Dec 8 ask: nothing outside the display, nothing that looks wrong, and every control reachable. Backup is `airace-v181-backup`. `sim.js` is byte-identical to v18.1 and the odds are unchanged; only `index.html` and `game.js` changed.

**How it was checked.** Beyond the 29-viewport audit, there is a new device matrix (`audit182-all.sh`, 30 profiles): iPhone SE / 13 mini / 13 / 15 / 15 Pro Max, Pixel 7, Galaxy S8, iPad Mini and iPad Pro, portrait and landscape, in WebKit and Chromium, plus a notch and home-bar simulation, a shrunken viewport for a dynamic browser toolbar, 130% large text, and 320 and 430 wide. Stricter detectors run in every state: anything past the viewport edge, clipped or overlapping text, content under the notch or home bar, text under 12px, touch targets under 44px, controls that cannot be scrolled to, and last items hidden under the bottom bars. `a11y-v182.js` adds axe-core, a keyboard walk, focus traps, aria states, reduced motion and a check that every desktop control exists on phones. The phone play-tests use real touch in WebKit.

**Layout on phones and tablets**
- Header and bars are solid on phones. Scrolled text no longer shows through the top bar, bottom actions or tab bar.
- With large text or at 320 wide, the five readouts wrap to a second row instead of cutting a label, the era pill drops when the date needs the room (the era track below still shows the era), and the era steps keep their spacing.
- Landscape phones: banners, header and ticker clear the notch like the portrait layout does, including on wide landscape phones like the Pro Max. The wordmark and the sound label drop on crowded landscape headers; the speed buttons are never squeezed.
- The explainer (tap a dotted term) now stays inside the visible area, clear of the notch and the home bar, and scrolls inside itself if it is taller than the screen. It no longer lags a frame for reduced-motion users.
- Debrief stat cells on phones now stack in one column. In two narrow columns, large text broke a value like "Takeover, locked in" after the comma. (A first padding tweak did not fix it; the one-column layout does.)
- The last item on each screen can always be scrolled clear of the bottom bars.
- Tablets: the power readout no longer touches the Build datacenter button.

**Touch and text size**
- Every touch target is at least 44px (buttons, speed, pause, menu, fold headers, summaries, tutorial controls, the inbox badge, takeoff rows and tiles that open an explainer). Inline glossary terms keep their 24px line height.
- Nothing on phones or touch screens is set under 12px any more; small labels got a little more letter spacing to stay readable.
- iOS: double-tap zoom is off on controls (`touch-action: manipulation`), and tapping plain text or empty space closes the explainer, which iOS does not report as a click.

**Keyboard, screen readers, contrast**
- Menu, assumptions, the treaty choice, the end card, the finale and the debrief take focus when they open, keep Tab inside, and give focus back to what opened them. Escape closes the explainer and returns focus to its term.
- A visible focus ring everywhere, on every Tab stop, and never covered by a bar.
- Toggles say what they are: pause, speed and sound carry `aria-pressed` and a name. The page has a hidden heading and a main landmark; live regions announce toasts, the explainer and the ending. Tiles, takeoff rows and the inbox badge answer Enter and Space.
- Contrast: options you cannot afford yet, the menu kicker and a few muted labels were raised to pass AA.
- Reduced motion: animations and transitions are effectively off, as before, and the explainer placement no longer animates.
- The page behind any overlay is locked on iOS too. While an overlay is open the sticky header used to scroll away behind it if anything moved the page; the header now stays put.

**Audit.** `audit182-all.sh` (device matrix) and `a11y-v182.js` are now part of `audit-all.sh`, which prints `V182_OK` when both are clean (`SKIP182=1` runs only the old 29 viewports). The old audit now ignores the hidden heading and the dev-only 50×/200× buttons, which were its only new false alarms.

**Result.** 29 viewports clean; 30 device profiles clean; axe, keyboard, focus-trap, aria and reduced-motion checks clean on 8 devices; zero console errors. `strat.js` at 40 seeds is identical to v18.1: race 0% good (33 extinction, 2 escape, 4 backlash), safety 30%, balanced 8%, treaty 40%, steady 3%, random 30%, idle 3%. WebKit phone play-tests at 375 and 390 and one landscape run played to an ending with zero console errors.

**Left alone on purpose.** The 50× and 200× dev speed buttons can crowd the header at 768 wide; they exist only with `?dev=1`. Era names ("Nets", "LLMs") are unchanged. Native browser font scaling is approximated by the 130% test, not tested on a device.

# Takeoff — notes (v18.1)

Two changes Andrew approved on Dec 8. Backup is `airace-v18-backup`. sim.js changed in one help sentence only (5× → 3×); the odds are unchanged.

- **Expanded news panel.** The open news history at the bottom now reads as its own panel. It has a quiet heading row at the top: "News" in the same small-caps label style as the section headings, with a small count on the right ("Latest 40 of 49"). The panel has a solid surface (#10151b), and the ticker gets a stronger top border (#46566a) and a soft upward shadow when open, so the game above is clearly separated. The heading row stays at the top while the history scrolls. The bar's own "Show more" / "Show less" still opens and closes it; no second close control was added. Checked on desktop (1440, 2560) and tablet (820 portrait, 1180 landscape).
- **Speed 5× → 3×.** The middle speed button now reads 3× and runs at 3× (measured live: 3.75 months in 5s against 1.25 at 1×). A saved speed of 5 now loads as 3. The landing-page note and the "How this works" note in sim.js say 3×. The toast batching that used to start at 5× now starts at 3×, so the new middle speed behaves as the old one did. There is no keyboard shortcut for speed. 1×, 50× and 200× (dev) are unchanged. `live.js` in the test folder now clicks the 3× button.

**Audit.** New `speed` state at all 29 viewports: the middle button reads 3×, no 5× remains in the page, the 3× tick rate is about 3× the 1× rate, and a save written at 3× and rewritten to 5 loads as 3. The `news` state also checks the expanded panel's "News" heading and solid surface. `audit-all.sh` prints `V181_OK` when these pass everywhere.

**Result.** 29 viewports all clean, zero console errors. `strat.js` at 40 seeds matches v18. A desktop play-test at 3× and a phone play-test opened and closed the news and played to an ending, with zero console errors.

# Takeoff — notes (v18)

Three fixes from Andrew's Dec 8 review of the live v17.2 build. Backup is `airace-v172-backup`. sim.js is unchanged; the odds are unchanged.

- **News moves into the bottom ticker.** On desktop and tablet, where the bottom news ticker is shown, the ticker is now the news section. Collapsed, it shows the latest item as before, with a "Show more" label and a chevron on the right. The whole bar is a button (at least 40px tall) with `aria-expanded` and `aria-controls`; Enter or Space expands it, Escape or "Show less" collapses it. Expanded, a panel opens upward from the bar with the full news history (the same last-40 list the old section showed), scrollable inside, up to about 46% of the viewport height. It pushes the layout rather than covering it: the page gets that much extra room at the bottom and scrolls by the same amount, so whatever sat just above the ticker stays just above the expanded history. The separate News panel under the chart is removed on these sizes. On phones (width up to 760px) and short landscape screens, where the ticker has always been hidden, the News panel stays in the World tab, with the same clearer fold header. No "show me" or explainer link pointed at the old News section (checked game.js, index.html and sim.js); `openNewsTicker()` is available if one is added later, and it opens the ticker where it is shown or scrolls to the News panel where it is not.
- **Ticker text.** The latest-item text used to be written 180ms after a change (a fade). It is now written immediately and only the fade is delayed, so the bar is never briefly blank.
- **Section expand arrows.** The small ▾/▸ glyphs on the News, The race, Work automated and Agents at work panels are replaced by a clear control: a brighter chevron that points right when closed and rotates to point down when open, plus a "Show more" / "Show less" label (the label is dropped under 380px wide, the chevron stays). The whole section header is the button, at least 40px tall, with `aria-expanded`. The same chevron and label are used on the other collapsible rows: Alignment in detail, Boosts, the treaty Full terms, Funded so far, and What slows control loss; those `<details>` rows now also carry `aria-expanded` and are at least 40px tall.
- **Menu top cutoff.** The sticky menu header ("Menu / Takeoff") was pulled up by a negative top margin of -22px (‑16px on short landscape). That margin was meant to cancel the card's 22px top padding, but the menu card has no top padding, so the margin instead pulled the list below the header up by 22px, and the header covered the top ~8px of the first row, "Pause when a decision arrives". The negative top margin is removed (the sideways negative margins that make the header span the card stay). The first row now starts 14px below the header on desktop, phone and zoom sizes. There are only two checkboxes in the menu, "Pause when a decision arrives" and "Sound"; nothing else was hidden above them. The other modals (new-run confirm, assumptions, debrief) and the treaty choice card have no sticky header; they were checked for the same problem and are clear.

**Audit.** `audit-v17.js` has a new `news` state: where the ticker is shown it checks the standalone News panel is gone, expands the ticker from the keyboard, checks the history matches the feed and the panel is on screen, checks pause and menu stay usable, collapses with Escape, and expands again by click/tap; where the ticker is hidden it checks the News panel is shown in the World tab. It also checks every visible collapsible header for `aria-expanded`, a chevron, and a height of at least 40px. The menu, new-run confirm, assumptions, debrief and treaty-choice states check that the first item sits fully below any sticky header inside them. `audit-all.sh` fails unless all of these pass at all 29 viewports (`V18_OK`).

**Result.** 29 viewports all clean, zero console errors. `strat.js` at 40 seeds matches v17.2. A desktop play-test (keyboard and mouse) and a phone play-test (touch) expanded and collapsed the news, folded a section, opened the menu with the first checkbox clear and toggled it, and played to an ending, with zero console errors.

# Takeoff — notes (v17.2)

A critical mobile bug on the live v17.1 build: on typical tall phones there was no way to buy a datacenter. Backup is `airace-v171-backup`. sim.js is unchanged; the odds are unchanged.

- **Root cause.** On phones in the usual tall-portrait class (375×667, 390×844, 430×932, and the same group) a v17 rule hid every buy button inside a lab resource row (`#p-lab .res .buy { display:none }`) so Hire and Add compute could move into the bottom dock. Build datacenter is also a `.buy` inside the Power row, so it was hidden too, and it was never added to the dock. Power still appeared once capability reached 4, but its only purchase control was `display:none`. Short phones (320×568) and short landscape already hid the dock and restored the in-panel buttons, so those sizes could buy; tablets and desktop were fine. No other purchase or action was unreachable — program Fund buttons, deployment options, hold, advocate, and lobby use other selectors.

- **Fix.** That hide rule no longer applies to the datacenter button. On tall phones the dock gains a third control, labelled Datacenter, with the same visible cost and can't-afford state as the panel button; it only appears after power unlocks, and it reads "2 under way" when two sites are already in the queue. When the dock itself is hidden (short portrait, short landscape), the in-panel Build datacenter button is restored, with the longer "two sites under way" label. Both stay tappable and disable when you cannot afford a site or the queue is full.

- **Audit.** `audit-v17.js` has a permanent `actions` state, and `audit-all.sh` fails the run unless every one of the 29 viewports can see every desktop action, none of them is covered, and tapping Build datacenter actually starts a site. A phone play-test built two datacenters by tap and played through to an ending, with zero console errors.

**Result.** 29 viewports all clean, including the new actions check, with zero console errors. `strat.js` at 40 seeds matches v16.1 / v17 / v17.1.

# Takeoff — notes (v17.1)

A follow-up to the v17 display pass, from a review of the 2560×1440 mid-game chart. Backup is `airace-v17-backup`. sim.js is unchanged; the odds are unchanged.

- **Chart y-scale.** At 2560×1440 (and, it turned out, at any size after a jumped, paused run) the y-axis showed only "2", the capability and alignment lines flattened along the top from about 2022, the end labels clustered in the top-right, and most era labels were missing. This was not a canvas-height or devicePixelRatio mismatch. The scale has a short easing term (`cv._ym`) so it can grow smoothly during ordinary play. After an instant jump — loading a mid-game state, a forced render, or crossing the "show the full 0–10.5 scale" threshold at capability 6 — a single draw only moved the scale 18% of the way, and because the run was paused it never caught up, so values above ~4 were all pinned to the top. The scale now snaps when the target jumps by more than 1, and on a forced `renderAll(true)`. Small steps during live play still ease. The chart box's ResizeObserver also watches height, not only width, and redraws at the new size.
- **Chart audit.** For mid-game, takeoff, the control-lost card, and rotation, the audit now checks that the plotted y-max matches the state, that every era at or below that max is labelled, that the current capability is not pinned at the top unless it really is there, and that the capability and control end-labels are not stacked on top of each other. It also checks that the canvas bitmap matches CSS size × device pixel ratio.
- **Treaty choice screen.** The hold / extend / lift card now runs in the audit at all 29 viewports. On short landscape phones the last option was clipped; the card is more compact there so all three choices fit, and it scrolls internally if it still has to. A new check flags a clipped last action when the card cannot scroll.
- **Tablet nits.** The "Boosts" line under the research slider wraps as whole metrics, not mid-phrase. The power readout is "3.5K / 3.9K" on one line with "powered" underneath, so it no longer breaks mid-number next to "Build datacenter". The debrief card is 680px wide, and 720px from 900px up, instead of staying 580px on large tablets.

**Result.** 29 viewports, including the new treaty-choice state and the chart checks, all clean, with zero console errors. `strat.js` at 40 seeds matches v16.1 / v17. `recap-v17.js` and `finales-v17.js` pass.

# Takeoff — notes (v17)

A responsive display pass. The game logic does not change: sim.js is byte-identical to v16.1 and the odds are unchanged. Backup is `airace-v161-backup`.

**How it was checked.** `airace-test/audit-v17.js` (run all viewports in parallel with `audit-all.sh <outdir> 7`) builds each game state through the dev hooks at every viewport. For each state it checks:
- horizontal overflow: the document, plus any painted element past the viewport edge;
- text or controls overlapping (glyph boxes, same layer, actually painted);
- content hidden under the sticky header or the bottom bars, with a scroll-to-the-end reachability check;
- anchors scrolled into view landing just under the sticky header;
- modals: fit the dynamic viewport, scroll inside, contain overscroll, lock the page behind, keep the close button visible;
- tall nested scrollers on touch;
- labels clipped or cut with an ellipsis, and controls whose text spills out of their box;
- touch targets under 40px on coarse pointers (inline glossary terms: 24px);
- chart canvases at device resolution, re-checked after rotating touch devices;
- the glossary popover staying on screen;
- fixed bars overlapping each other.

States covered: title, tutorial, mid-game, phone tabs, tap-to-explain, menu, endings list, assumptions, treaty, takeoff panel, control-lost card, play-out strip, finale, debrief, share card, and rotation.

Viewports (29):
- phones: 320×568, 360×740, 375×667, 390×844, 393×852, 412×915, 430×932;
- phones in landscape: 844×390, 667×375;
- tablets: 768×1024, 820×1180, 834×1194, 1024×1366, and in landscape 1024×768, 1180×820, 1366×1024;
- desktops: 1024×640, 1280×700, 1280×800, 1366×768, 1440×900, 1536×864, 1920×1080, 2560×1440, 1600×600;
- browser zoom: 1280×800 at 125% and 150%, 1440×900 at 125%, 1920×1080 at 150%.

Touch emulation was on for phones and tablets.

**What it found and what changed.**
- **Tablets had no layout of their own.** From 761 to 1150px, the inbox and programs dropped below everything else, so a decision could sit a screen and a half down.
  - Now 761–1099px uses two columns: the lab on the left; the inbox, then the world, then programs on the right.
  - 1100–1279px keeps three columns with slimmer sides.
  - The center and right columns sit in a new `#side2` wrapper. It is `display:contents` everywhere else, so desktop and phone layouts are unchanged.
- **Phones in landscape were nearly unusable.** At 667×375, the sticky header plus the hire dock and tab bar left about 140px for content.
  - Short landscape screens (height up to 500px) now get a compact header: no era track, no stat notes, no ticker.
  - Phone landscape also hides the hire dock (Hire and Add compute go back into the lab panel) and uses a 48px tab bar.
  - The 320×568 phone, in portrait, also moves the dock back into the panel.
- **Big screens.** At 1920 and 2560, content was capped at 1520px while the header ran edge to edge.
  - Content now widens to 1760px from 1700px and to 2120px from 2200px, with wider columns and a taller chart.
  - The header, status bar, era track, banners and ticker align to the same column edges.
- **Touch targets.** Speed buttons, pause, sound, menu, panel folds, the research slider, disclosure rows, "Got it" and "Next", menu checkboxes, the menu close button, search, play-out "Stop", share buttons and program "Fund" were 19–38px. All are 40px or more on touch devices. The inbox badge keeps its small pill inside a 40px tap area.
- **Narrow phones.** At 400px and below, the header drops the era chip (the era track already marks the era) and the sound button (sound is in the menu), so the remaining controls fit at 40px. At 360px and below, the status labels tighten so CAPABILITY and ALIGNMENT fit.
- **Clipped labels.** These now wrap instead of cutting off:
  - impact tiles ("SAFETY RE…", "REGULAT…");
  - rival subtitles;
  - status notes on tablets;
  - the play-out strip;
  - decision headers ("board decides in 4 mo" wrapped mid-phrase).
  The five impact tiles now lay out as 3 + 2, or one row of five at 1440px and up, instead of 4 with an orphan. The one-line news ticker still truncates by design; the full text is in News.
- **Buttons.** "Build datacenter" text ran past its button edge; buttons in rows no longer shrink.
- **Menu.**
  - The sticky header was positioned 22px too high, clipping "MENU" once scrolled.
  - The sticky search box overlapped the header and floated over the endings list. It now sits with the notes it searches, pinned just under the measured header height.
  - Modals now lock page scroll behind them (`body.modal-on`).
  - Modals contain overscroll and size to `100dvh` minus the safe areas, with safe-area padding.
- **Popover.** On phones, the glossary popover could run off the bottom (seen at 667×375). It now flips above its anchor or clamps to the screen, and scrolls internally if it is taller.
- **Anchors.** The page's scroll padding is the live header height (`--chromeH`). Some elements also had a fixed `scroll-margin-top` of the header height, which doubled the offset: "show me" scrolls landed about a header lower than intended. Targets now add only a small margin.
- **Safe areas.** The header, content, dock, tab bar, ticker, modals, finale and choice screens pad for notches and home indicators (`viewport-fit=cover` was already set).
- **Chart.** The chart redraws when its box changes width (ResizeObserver) and after orientation changes, not only on window resize. Banners clamp to the screen when the header has scrolled away.

**Result.** 29 viewports and 533 state checks, all clean, with zero console errors. The first pass found about 2,450 issues; most were touch targets and modal behavior, and some were false positives the audit then learned to skip, such as closed `<details>` content and overlay layers. Screenshots are in `airace-test/shots/v17/final`.

**Regression.**
- `strat.js` at 40 seeds is identical to v16.1: race 0% good (extinction 33, escape 2, backlash 4, rival+ 1), safety 30%, balanced 8%, steady 3%, treaty 40%, random 30%, idle 3%.
- `recap-v17.js` passes (RECAP_V16_OK).
- `finales-v17.js` covers all 19 endings, with no repeated sentences.
- `peek-v16.js` passes, and so does `assume-v17.js`.

**Open.** The treaty "hold, extend or lift" choice screen is checked by peek at desktop only, not across the whole matrix.

# Takeoff — notes (v16.1)

A cleanup on the v16 severity work. Odds are unchanged. Backup is `airace-v16-backup`.

- **Control-lost card.** "Who still decides" and "Whose values" lines that say "even if the values held" / "if they held" now appear only when the player's estimate of the true gap still includes a passing outcome. When the estimate is already past the test (including extinction only), those rows are hidden, so the card no longer talks as if the values might have held.
- **Outcome-scale overflow.** If the estimate runs past the right edge of the four-band scale (in the takeoff panel and on the control-lost card), the marker stays open at the edge and a cue shows the actual range with an arrow: "2.97–4.23, past this scale". It is no longer pinned silently.
- **Escape ending.** "An uncontrolled copy" stays its own ending, so strategy counts do not change. The copy is the same system, so the true-gap test at the moment it left (frozen if control was already lost) sets a severity tier: values held, sidelined, takeover, or extinction. The finale, debrief, epilogue, share card and endings-list hint all say so. A found escape also marks that tier in the list.
- Strategy check, 40 seeds: unchanged from v16 (race 0% good, extinction 33, escape 2, backlash 4; safety 30%; balanced 8%; treaty 40%). Both race escapes land in the extinction tier.
- Tests: `finales-v16.js` (now includes all four escape tiers; no repeated sentences), `peek-v16.js` → `shots/v161/final`, `recap-v16.js` at five viewports. Zero console errors.

# Takeoff — notes (v16)

Severity tiers for loss of control. Backup is `airace-v15-backup`. The point: if control is lost while alignment is unsolved, it can end humanity, and once control is gone alignment is the only safeguard left.

- **Tiers.** When control is lost and the true-gap test fails, the distance past the test (true gap at loss minus the bar, 0.62/0.70/0.78) sets the outcome:
  - up to 0.40 past: **Humanity sidelined**. People survive, permanently without a say.
  - 0.40–1.20 past: **Takeover, locked in**. The system takes the levers, and the arrangement is permanent.
  - more than 1.20 past: **Human extinction**.
  - (`SEV`, `severityOf`, `lossSeverity` in sim.js.) These thresholds are a modeling choice, and the assumptions panel says so.
- **Rivals.** A rival's failure uses the same three tiers. Its severity comes from the same draw that decides whether its values held (`rivalTierOf(u, p)`), with milder tiers more likely as shared safety work raises p. No extra random draw, so all other outcomes are unchanged.
- **Consistency fix.** Capture or gradual disempowerment can settle before capability 10 only if the values passed. Before, a run that failed the test could end as "Aligned, to someone". Strategy counts did not change.
- **Visible before the end.**
  - The takeoff panel has an "If control were lost now" row: a four-band outcome scale with your estimate (measured gap ± 1σ) drawn on it, and the worst outcome it reaches.
  - The control-lost card now says that only the values protect people from here. "Already decided" gained "What is at stake": survival, plus the scale and the outcomes your frozen estimate spans. The true gap can sit outside the estimate.
  - Tap-to-explain term: `severity`.
- **Endings.**
  - Finales: new for sidelined and extinction; the takeover finale gains a lock-in beat; rivals get tier-specific beats, and their "Final state" shows the tier.
  - Debrief: it now says that alignment, not control, decided this, gives how far past the test the true gap was, and adds an Outcome range row.
  - Each tier has its own epilogue and real-world parallel, with a rival tier tag.
  - Share card and summary: they name the tier or the miss.
  - The endings list has 13 entries; a rival tier also counts as reaching that tier.
- **Sources added:** CAIS Statement on AI Risk (2023), Grace et al. 2024 (2,778 researchers; median 5% on outcomes as bad as extinction), Finnveden, Riedel & Shulman (2022) on lock-in. Bengio et al. 2024 (Science) is used for "marginalization or extinction of humanity".
- **Landing.** The thesis line names the stakes. The specimen run (balanced, seed 1001) now ends "Humanity sidelined", missing the test by 0.23.
- **Strategy check, 40 seeds.**
  - Good outcomes are unchanged: race 0%, safety 30%, balanced 8%, steady 3%, treaty 40%, random 30%, idle 3%.
  - Bad tiers (own system + rival):
    - race: extinction 33, escape 2, backlash 4.
    - safety: no losses of its own; rival sidelined 7 / takeover 2 / extinction 5.
    - balanced: sidelined 10 / takeover 10 / extinction 1; rival takeover 3 / sidelined 1.
    - steady: sidelined 5 / takeover 21 / extinction 4; rival 3.
    - treaty: rival sidelined 6 / takeover 2 / extinction 1.
    - idle: sidelined 3 / takeover 9 / extinction 6; rival 8.
- **Tests:** `airace-test/peek-v16.js` (real playthroughs: race → extinction at 1440 and on phone; balanced → sidelined and takeover; safety → rival extinction on SE; treaty; flourish), `finales-v16.js` (16 forced endings including each rival tier, no repeated sentences), `recap-v16.js` (5 viewports), `assume-v16.js`. Screenshots: `shots/v16/final`, `shots/v16/finales`.

# Takeoff — notes (v15)

An endgame clarity pass. The odds and thesis are unchanged. Backup is `airace-v14-backup`.

- **What the post-loss phase is for.** When control is lost, the game pauses on one card ("Control is lost"). It shows what is **already decided**: whether the values held (the true-gap test is taken at the loss date, against the true gap then) and control itself (gone for good). It also shows what is **still open** in the model: who reaches capability 10 first (you vs the leading rival); whose values, for state/firm-aligned runs without a charter or framework (Fund button for the safety framework); and who still decides, when automation is high with wide deployment and no transition program (Fund button for the transition fund). It states when the run ends: when any lab reaches 10, or from 8.15 if an open question settles first.
- **Two honest choices.** *Keep playing* gives you the real levers that still matter. *Play out the ending* runs the remaining months automatically at about 1.1 s per month, using your current settings; the board answers the inbox. A strip shows the date, you vs the rival, a progress bar, and Stop.
- **One moment, then a quiet state.** The four simultaneous control-lost messages (banner, toast, ticker, endmail) are now one card. After that a slim strip stays ("Control lost · the run ends when any lab reaches 10 · Still open (N)"). The end-watch panel, the ending warning mails and the ticker duplicate are suppressed after loss; the item stays in the news feed. The era banner does not cover the card. The card sits in the page flow, so it never covers the tutorial note. "Control has been gone for 0 months" now reads "Control was lost this month".
- **Test bar frozen at loss.** `stats.barAtLoss` keeps the bar (0.62/0.70/0.78) fixed at the loss date, so "decided at loss" is literally true. All 40-seed strategy outcomes are identical.
- **Staged finale for every ending.** Before the debrief, a "How it ends" overlay shows the whole-run chart. Dated beats appear one at a time (self-improvement, control lost, the crossing or trigger), then "After the run" beats (dated after the end, labeled as a sketch of the model, not a forecast). It closes on a **Final state** title and line. Show all / See the debrief. Under reduced motion everything shows at once. None of its sentences repeat the debrief.
  - Flourish: the values held; good outcomes, not human control.
  - Takeover: goals that were not intended; quiet acquisition; people no longer shape what happens.
  - Rival: "{lab} got there first"; their values held (mid) or did not (bad).
  - Treaty: the cap takes effect, holds, and comes up for renewal; deferred, not answered. The hold/extend/lift choice card still comes first.
  - Capture: aligned to a narrow principal.
  - Disempowerment: formal authority stays with people, the decisions don't.
  - Escape, misuse, backlash, runway and stall each get their own short sequence.
- **iPhone SE (375 px).** The top bar is tightened under 380 px. The lost-card actions come before the detail columns on phones. Every status label was checked for fit.
- Strategy check, 40 seeds (unchanged): race 0%, safety 30%, balanced 8%, steady 3%, treaty 40%, random 30%, idle 3%.
- Tests: `airace-test/recap-v15.js` (the v13.1 suite at 5 viewports including 375×667), `peek-v15.js` (real policy playthroughs to control loss, playout, finale and debrief), `finales-v15.js` (all 11 endings forced), `phchk-v15.js` (SE label fit). Screenshots: `airace-test/shots/v15/final`, `shots/v15/finales`.

# Takeoff — notes (v14)

A UI and design pass. The model, odds, mechanics and v13 clarity work are unchanged; sim.js is untouched. Backup is `airace-v131-backup`.

- **Design system.** Inter for the interface, IBM Plex Mono for every number, and Source Serif 4 for display titles. `:root` holds the tokens for color, radius (6/10/14), elevation and easing. The semantic colors are capability blue, alignment green, control pink, rivals amber, takeoff violet and danger red. The canvases read the same CSS variables (`pal()`), so a color means the same thing everywhere.
- **Chart.** Era bands are tinted (risk eras warm), and there is a soft fill between capability and alignment, a red over-the-limit zone, a dotted limit line, and gently glowing lines with live end points. The line now grows smoothly between monthly samples (about 20 fps while running, and only when visible). Pill annotations mark "Self-improvement begins", "Control lost" and "Treaty cap". Your decisions show as a quiet rug of diamonds on the axis. Hover (desktop) or tap (phone; it clears after about 4.5 s) shows a readout with date, capability, alignment, gap (red when over the limit), control, top rival and any nearby decision. The y-scale eases instead of jumping.
- **Top bar.** The era pill and era track use the same colors. The era track is one continuous rail: a node per era, the threshold number, and a fill showing progress through the current era. The status strip has mono numbers and small color keys.
- **Takeoff and control lost.** Each shift is felt: a violet (then red) line on the chrome, a one-time light sweep, a chart glow, a soft edge vignette and a tinted background. All of it is disabled under prefers-reduced-motion.
- **Title screen.** Two columns on desktop. The right column is a real run of this model (strat.js balanced policy, seed 1001, sampled every two months; data in `SPECIMEN`), drawn in progressively and labeled as such. Lab doctrines are a 2×2 card grid.
- **Endings.** A larger serif title in the ending's tone with a soft tonal glow, stat cells in mono, and a taller chart with a hover readout. The share card was redesigned: a serif title, a 2×2 stat grid, an era-banded run chart with self-improvement and control-lost markers, the seed, and the URL.
- **Buttons and panels** share the same radii, hover and pressed states (scale .97–.98), focus ring, and a clear affordable vs disabled contrast. The tap-to-explain card is wider and tighter on short screens, so it never covers the tutorial card at 1280×700.
- **Phone.** The top bar and status strip were tightened to fit the new fonts (every label checked for clipping on iPhone 13), with a compact era track and a smaller specimen chart.
- Strategy check, 40 seeds (unchanged): race 0%, safety 30%, balanced 8%, steady 3%, treaty 40%, random 30%, idle 3%.
- Tests: `airace-test/recap-v14.js` (the v13.1 suite at 4 viewports), `peek-v14.js` (title, mid-game, hover, takeoff, control lost, ending, share card; out dir as argv), `phchk-v14.js` (phone label fit), `rm-v14.js` (reduced motion). Screenshots: `airace-test/shots/v14/final`.

# Takeoff — notes (v13.1)

Two small clarity fixes on top of v13. The model, odds and everything else are unchanged.

- **Just-in-time notes** no longer stack into a "2 updates" toast. They queue as a single quiet card, one at a time, with a "1 of 2" label and a Next (or Got it) button. The full write-up still goes to the inbox.
- **Tap-to-explain cards on desktop** flip or shift so they do not cover the tutorial card, and they stay inside the window. Phone tap behavior is unchanged.
- Strategy check, 40 seeds: unchanged (race 0%, safety 30%, balanced 8%, treaty 40%).
- Tests: `airace-test/recap-v131.js`.

# Takeoff — notes (v13)

The clarity pass for non-researchers: the model, the odds and the thesis are unchanged. The aim is that a smart non-specialist can read every number.

- **Two lines, two names.** The **limit** (shown in the top bar as the white mark) is the measured gap. It starts at 0.45 and rises with evaluations (+0.25) and control protocols (+0.15). Above it, incidents worsen and containment fails more. The **true-gap test** (≤ 0.62 / 0.70 / 0.78 with safety depth) applies once, to the true gap at the moment control is lost, and decides the ending. "Tolerance" no longer appears anywhere.
- **Status strip.** Plain notes under each number ("of 10 · next era at 6", "limit 0.85 · 0.07 over"), plus a gap state chip and an inline bar. Control stays hidden until it matters (capability 4.6 or any slip) and is introduced just in time when it appears. Tapping any readout or World tile opens a card with what it is, what good looks like, what moves it, and the current value (`TERMS` in game.js).
- **Phone chrome** is ~137 px, down from ~470: one top row and one status row.
- **Takeoff panel.** It has a status pill and ETA, a one-line purpose, and four rows with bars: control, measured gap vs limit, true-gap test (with your estimated range and pass/fail odds), and AI labor. Containment tools are compact rows. "What slows control loss" is a checklist that opens on demand.
- **Cause and effect.** The money line is plain ("+$188K a month", with sales and grants in and costs out). The split shows whether the gap is widening or narrowing, and when it reaches the limit. Deployment appears once there is something to deploy, as stacked rows. The treaty box has a requirement checklist with live values, with full terms behind a disclosure. The multipliers and the funded list fold away. The chart has an empty state. The coach copy is plainer.
- **Endings.** Every ending was audited (`airace-test/endaudit.js`) for repeated sentences and numbers. Leads now explain what drove the ending, and numbers live only in the stat rows. Early capture and disempowerment no longer say you reached capability 10.
- **Scroll.** Scroll padding tracks the chrome's live height (ResizeObserver). The tests check that the coach card, the takeoff panel and the inbox land below the bar.
- Sound master 0.35 → 0.28, still off by default.
- Strategy check, 40 seeds (unchanged): race 0%, safety 30%, balanced 8%, steady 3%, treaty 40%, random 30%, idle 3%.
- Tests: `airace-test/recap-v13.js` runs real first-run clicks, a real-time stretch, then plays to takeoff and an ending at 1280×800, 1280×700, 1440×900 and iPhone 13 with zero console errors. Self-critique: `airace-feedback/1203-v13-selfcritique.md`.

# Takeoff — notes (v12)

Playtest pass after Andrew’s recorded v11 session (2 Dec 2026). Backup is `airace-v11-backup`. Save key remains `takeoff.save.v5`. Thesis and 40-seed strat.js numbers are intended to stay unchanged: layoff and compute-release are player-only, and alignment still does not restore control. High measured alignment with a takeover remains a modeled outcome, now made legible.

- Cash is visible again in the lab panel and next to Programs, as well as in the status strip.
- When runway is short or the lab is overdrawn, you can let staff go or release compute.
- Deployment is the three explanation cards only. Each card shows product revenue and net after costs (the same net as the lab panel). An empty state explains that the settings diverge once a product is for sale.
- A labeled gap-versus-tolerance bar sits in the status strip. Datacenter site counts are shown once power comes online.
- Takeoff tools state their purpose and current effect (tripwire threshold, sandbox, kill switch). If capability growth is ~0, the UI says why. A “Takeoff has begun” chip marks the purple state. After control is lost, a persistent banner says the ending now depends on whether the true values already held.
- Control copy is explicit: it falls as capability rises; raising measured alignment does not restore it. The programs and pauses that slow the slide are listed when they apply.
- Debriefs lead with a causal “why,” including income versus burn for a runway ending, and measured versus true alignment for a takeover.
- The treaty consider panel names the Bloc program (the nation-state rival) and matches the program card on odds, caps, and verification.
- Found endings in the menu are visually marked and keep a short blurb; unfound hints are less explicit.
- Donating compute now states the later benefit: safety research ×1.1, and a small treaty help.

# Takeoff — notes (v11)


Playtest pass after Andrew’s v10 run. Backup is `airace-v10-backup`. Save key remains `takeoff.save.v5`. Thesis and 40-seed strat.js numbers are unchanged from v9/v10. A follow-up pass de-duplicated the treaty program card, used “tolerance” consistently in the debrief and what-if (with a short note that it rises with safety work), and added phone scroll room under the active treaty panel.

- The data wall was always a ×0.50 cap on capability growth above 5.5 until you fund a synthetic-data pipeline or take a data deal. That effect is now visible: a dashed line on the chart, a before/after /yr note in the research panel and program card, and a toast when you lift it.
- The menu has a close X at the top, pinned search, Esc, backdrop click, and a downward swipe on a phone. Endings were rewritten so catastrophic outcomes are concrete (what loss of control means, that it is irreversible, the true/measured gap and the alignment window at loss). Good endings note how narrow and contingent they were. The menu list is a record, not a score.
- News sits under the chart, compact, and opens by default.
- Cash, Capability, Alignment, Control, and Gap appear once, in the status strip. World tiles keep sentiment, regulation, safety record, security, and incidents. Era “next / capped” copy moved under the chart. The era track in the chart and top bar is unchanged.
- Specification / robustness / honesty were hidden from the gameplay UI (they added complexity without a clear play decision). They remain in the glossary and in the sim.
- Deployment settings now show live revenue, misuse risk, and incident risk, and a toast of the change when you pick one.
- First load resets scroll so the lab is not under the sticky chrome, and the tutorial is a clear in-flow card.
- An International treaty panel states the mechanics in numbers when you consider a deal and while the cap is in force: growth now vs capped, rival behavior, verification, and the 24-month clock.

# Takeoff — notes (v10)

Ending-experience pass on top of v9. Save key remains `takeoff.save.v5`. Found endings are stored in `takeoff.opts`, not the save. The thesis and balance are unchanged: 40-seed strat.js matches v9 (node/scripted play still auto-resolves a 24-month treaty). In the interactive game, endings no longer appear as a modal mid-run.

- Before any ending fires, an “Approaching ending” strip shows the condition and progress (for example, “Treaty holding: 18 of 24 months to a stable pause”). Inbox notes warn as thresholds are crossed. Signing a treaty now states the 24-month span up front.
- When a condition is met, a final beat names it with numbers. The treaty offers a choice: hold the pause and end here, extend the cap 12 months, or lift it and keep racing (an overhang may run hot). Other endings show the trigger, then the debrief.
- The debrief opens with a tight “Why the run ended” block (the condition plus a few key numbers as stat rows), then a short epilogue about what the world looks like and what is still unresolved — not a restatement of the facts. Chart year ticks always include the ending year, without crowding. Epilogue dates follow the ending month; the old “retrospective +14 months” line is gone.
- The pause ending now says what the pause bought (alignment and gap during the cap, verification), what is still unresolved (politics, overhang), and that this is a hard-won, still-fragile outcome.
- The menu lists endings you have found by title, and a short hint for ones you have not.

# Takeoff — notes (v9)

A demo-ready pass for people in the field: alignment researchers, policy and governance, and lab staff. Built on the v8 layout. Save key remains `takeoff.save.v5`. The thesis is unchanged: in this model, loss of control is likely at superintelligence, and true alignment is the remaining safeguard.

- A title screen states the goal and the thesis, and links an inspectable Assumptions panel (what the model assumes, where experts disagree, and what was left out). Glossary and debrief entries carry further reading — real papers and reports only.
- Onboarding is tighter; a run is framed as about 15–25 minutes, with 5× available once the controls are clear.
- The debrief is the payoff: a timeline, a counterfactual, a share card, a copyable link (seed and ending), and further reading.
- Phone leftovers: takeoff footnote sits above the control buttons; hire/compute in the lab panel are hidden in favor of the dock so alignment facets can reach the first screen; tile captions wrap to two lines.
- A modest alignment-window widening applies only when several safety programs are in place, so a balanced path can occasionally reach a good ending without making a race win. Numbers are in the report via strat.js.
- Favicon and an Open Graph image are included for link previews.

# Takeoff — notes (v7)

UI pass on top of the v6 model. A follow-up compacted the left column so alignment facets stay on-screen at 1280×800 and 1280×700, moved takeoff controls clear of the phone dock, and stopped chart labels from clipping. No meaningful balance changes; save key remains `takeoff.save.v5`.

- Toasts are an in-flow rail under the status strip, so they no longer cover the facet panel, takeoff controls, or tiles.
- Alignment facets live inside the research-split panel as a disclosure, not a second bolted-on card. Takeoff speed, compute overhang, open-weights, and treaty verification show as quiet chips or footers when they matter.
- Hierarchy: more space, slightly larger type, clearer clickable states on hire/compute, disclosure chevrons, and phone tabs. The phone header is a two-row grid; the two-row status strip and dock/nav offsets were cleaned up (including safe-area).
- Sounds stay off by default.

# Takeoff — notes (v6)

Save key: `takeoff.save.v5` / `s.v = 5`. Older v4 saves will not load (alignment facets, takeoff draw, rival postures and new endings would break mid-run).

The thesis is unchanged: in this model, loss of control is near-certain at superintelligence, and true alignment is the remaining safeguard. This pass patches holes experts would poke, and puts the main counterarguments in the notes so skeptics are heard.

- Alignment is now three facets — specification (outer), robustness (inner / goal misgeneralization), honesty (appearance vs substance) — plus a true composite. Measured alignment can run ahead of the substance; RLHF is the clearest example. Uncertainty grows with evaluation awareness as capability rises, and shrinks with evals, interpretability, and investigating warnings.
- A takeoff speed (slow / medium / fast) is drawn per run and revealed only as signs appear. A pause still allows a compute and algorithm overhang that can jump capability when training resumes.
- Misuse is a separate catastrophe channel from misalignment. Open weights have three options (full, lagged, closed) with different catch-up, research, and misuse tradeoffs.
- Rivals have an explicit posture and react to publications, a safety framework, and a treaty call.
- Treaties without hardware-enabled verification can be cheated; inspections are not assumed to be watertight.
- New endings: misuse; capture (“aligned to whom”); gradual disempowerment. Flourish still requires a tight true-gap at the moment control was lost, and is no longer the only “aligned ASI” landing.
- Explainers, glossary, debrief and parallels cover these terms without invented quotes or statistics. Labs stay fictional.
- UI: the status strip still shows measured alignment; “Alignment in detail” and a quiet takeoff-speed line appear later (progressive disclosure).

Deliberately left out of the sim, because they would make the game unreadable: a full chip-supply / smuggling model; formal corrigibility and multi-site kill-switch politics; calibrated year-by-year forecasts; complete multipolar bargaining; a wage/GDP fiscal model; data, parameters and algorithms as separate stocks. The critique file records the holes that remain.
