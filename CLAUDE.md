# GrooveScribe — project guide for Claude

Browser-based drum-notation editor. Runs entirely client-side (no server, no
build step). A groove is encoded in the URL, rendered to sheet music as SVG
(via the vendored `abc2svg`) and played back as MIDI (via `jsmidgen` +
`MIDI.js` soundfonts).

## Running & developing

- **Serve locally:** `npm run serve` (→ http://localhost:8000). You MUST serve
  over HTTP — opening `index.html` via `file://` breaks soundfont loading
  (CORS on the `*-ogg.js` files).
- No compile/bundle: source in `js/` is loaded directly as native ES modules
  (`<script type="module">`). Editing a file = refresh the page.
- **Build (optional):** the site needs none (GitHub Pages serves the repository as it is), but `npm run build`
  copies just the website's files into `dist/` for hosts that want a build command and an output folder (Mike's
  request, for his web developer): the app's pages and asset folders plus `html_examples_and_tests/`, without the
  tests, tools or source recordings. `npm run build:www` makes the same into `www/` for the Capacitor phone app,
  without the examples. Both come from `scripts/build-www.mjs`; neither folder is committed. Nothing is minified or
  changed: `dist/` serves exactly what the repository does (the e2e suite passes against it, except the two
  "inside another site's frame" tests, whose host page is a test file).
- **AWS Amplify** (where Mike's final build will live): `amplify.yml` runs `npm run build` and publishes `dist/`; no
  `npm ci` (the build uses only Node's own modules). Addresses written into the code still name the old homes and need
  the new domain when it is known: `index.html`'s Open Graph image (montulli.github.io), the embed player's link to
  the editor (`embedPlayer.js`, https://www.mikeslessons.com/gscribe/) and the Share box's "full GrooveScribe" link
  (`urlSerialization.js`, www.mikeslessons.com/gscribe). The Share box's short-link option, which used Firebase Dynamic
  Links (shut down by Google in 2025), was removed: it could only ever untick itself.
- **Windows:** setup is in `WINDOWS_SETUP.md`. The E2E snapshots are Linux-only
  (`*-chromium-linux.*`), so skip `npm run test:e2e` on Windows and never commit
  `*-win32.*` snapshots; everything else in the verify loop runs as normal.

### Verify loop (run after every change; all must stay green)

| Command                | Expectation                                                                                                                                                                                                                                                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`             | Vitest unit suite — **1006 pass**                                                                                                                                                                                                                                                                                          |
| `npm run test:e2e`     | Playwright golden-master + UI flows — **430 pass**. Byte-identical SVG+MIDI snapshots; this is the real proof that a refactor changed nothing functional. Finishes in <5 min by design. The `playback.spec.js` timing tests can fail on a busy or audio-less machine (no notes heard); rerun them before blaming a change. |
| `npm run lint`         | ESLint — **0 errors, 23 warnings** (all SonarJS cognitive-complexity, an accepted refactor backlog; `--max-warnings` in `package.json` fails a 24th, so lower it when one goes)                                                                                                                                            |
| `npm run typecheck`    | `tsc --noEmit` checkJs via JSDoc — **0 errors**. A new form field read by id goes in `types/globals.d.ts`                                                                                                                                                                                                                  |
| `npm run knip`         | no unused exports/files                                                                                                                                                                                                                                                                                                    |
| `npm run format:check` | Prettier clean (`npm run format` to fix)                                                                                                                                                                                                                                                                                   |
| `npm run check`        | lint + typecheck + format:check + test in one shot                                                                                                                                                                                                                                                                         |

In browser tests, press Play with `pressPlay` (helpers.js): the button only works once the drum sounds have
loaded, and a click before that is dropped.

Standing rule for all refactoring here: **nothing functional may change** —
prove it with the golden-master E2E, not by eyeballing.

## Git workflow

- **Never commit on `master` or push to it.** All changes reach `master` through a reviewed pull request.
- Start each piece of work on a new feature branch (`git switch -c <short-description>`), branched from
  `master` unless the user names another base branch.
- Commit there, push the branch (`git push -u origin <branch>`), and open a PR into `master`
  (`gh pr create --base master`); the PR is how the change gets merged.
- **Open a pull request only when the user asks for one**, each time: finishing or pushing a change is not a request,
  and the reviewer is not to be bothered with small changes. While a PR from a branch is open, every push to that
  branch joins it, so ask before pushing more work there (or open PRs from a separate snapshot branch).
- If the working tree is on `master` when changes are ready to commit, create the feature branch first:
  the uncommitted changes move to it.
- Enforced by a PreToolUse hook (`.claude/hooks/protect-master.mjs`, registered in `.claude/settings.json`)
  that blocks `git commit` on `master`/`main` and any `git push` targeting them.

## Working with Mike

Mike (GitHub `mikeslessons`) is a drum teacher (MikesLessons.com) redesigning GrooveScribe; he isn't a programmer.
Lou Montulli (`montulli`) is his co-creator of GrooveScribe: he owns the repository, reviews and merges. Brad is
Mike's web developer for MikesLessons.com (he deploys the site, e.g. to AWS Amplify, and has access to Mike's fork).

- **Branches:** Mike's work goes on `feature/mike_design_ideas`. Pull requests to Lou go into
  `feature/mobile_ux_redesign` (Lou publishes from there to `gh-pages`), opened only when Mike asks, from a snapshot
  branch (e.g. `mike/<topic>-<date>`) so later pushes don't join it. Lou sometimes merges `feature/mike_design_ideas`
  himself: before opening a pull request, check whether his branch already has the work (then there's nothing to send).
  Lou also improves his branch himself (e.g. a playback speed-up, Dec 2026): before starting new work, fetch
  `feature/mobile_ux_redesign` and bring anything new into `feature/mike_design_ideas` (a fast-forward when Mike's
  branch is simply behind; otherwise a merge, never a force push), so Mike's work builds on Lou's latest.
- **Pushing:** always push Mike's work to `feature/mike_design_ideas` on `montulli/GrooveScribe` (Mike's standing
  instruction; he asks Lou separately). A cloud session needs `montulli/GrooveScribe` as its repository to push there:
  one with only the fork `mikeslessons/GrooveScribe` cannot add it (same name), so start the session from montulli's.
- **Mike's test site:** his fork `mikeslessons/GrooveScribe` serves `feature/mike_design_ideas` at
  https://mikeslessons.github.io/GrooveScribe/ for his testers. He updates it himself with **Sync fork → Update branch**
  on GitHub; after a push, remind him to sync (or to `git pull` in his Codespace, where he previews with
  `python3 -m http.server 8000`, reopening the preview from the **Ports** tab, and refreshes with Disable cache).
- **The golden ratio** (Mike's rule) sets a heading's size over the text it heads: the sheet music's title 24 over
  the author and comment at 15, dialog titles (`.navModalTitle`) 20 over their 12px labels (`.navModalLabel`), the sidebar's More
  tiles 16 over 10; its big tiles (20 over 12) and the help page's headings (32 over 20) were already on it. Mike
  prefers reaching the ratio by making the smaller text smaller, not the bigger text bigger (nothing "bloated"). Sizes set for use (the full-screen
  count, the player's readouts, buttons, menus, the note grid) are left as they are.
- **Less is more:** GrooveScribe began (with Lou, about a decade ago) as notation for drummers that doesn't scare
  them off the way Sibelius or Finale do. Lean toward leaving things out; when proposing a feature, count "keep it as
  it is" as a real option. (He turned down options on the full-screen count for this reason: they're in the player's
  Options menu.)
- **Design changes:** show PNG mock-ups first (screenshots of the real page, laptop and an iPhone held sideways),
  2-3 options with a recommendation, then build the one he picks. He often fine-tunes in small steps afterwards.
  Designs are his own: never copy another app's look.
- **Label every picture:** each PNG shown to Mike (mock-ups, screenshots, before / after, downloads) carries the
  device in a strip across its top, burned into the image: "iPhone (sideways)", "Laptop", "iPad", "Desktop" (with
  the option or "Before" / "After" where it helps), so he knows what he is looking at even when he saves or
  forwards it. A crop of one part (a dialog, the sidebar) still names the device it was taken on.
  `python3 scripts/label-png.py in.png out.png "Laptop"` adds the strip.
- **Talking to him:** plain language, no jargon or code; say what he'll see or hear, and how to check it. Ask one clear
  question when a choice is his. Don't warn him that work may take a while: he's happy to wait for it to be done right. Finished screenshots or audio demos are welcome.
- **Drum recordings:** he uploads WAVs (often as `... - Side 1.wav`); they go in `soundfont/NewDrumSamples/<Kit> WAV/`
  under the names `build_kit.py` expects, and `python3 soundfont/NewDrumSamples/build_kit.py <kit> "<folder>"` rebuilds
  the kit. Level by loudness: keep a kit's normal stroke where it was (`GAIN_DB` per kit), keep the balance he
  recorded between strokes, nothing over full scale, and per-sound tweaks he asks for in `EXTRA_DB` with a comment.
  Check that only the intended sounds changed, run the drum kit tests, and send him a short MP3 demo. The Rock kit's cross stick is the Pop (Standard) kit's
  sample (Mike's choice; `SKIP` in build_kit.py keeps a rebuild from replacing it).
- **Keep it shippable:** run the verify loop, commit and push to `feature/mike_design_ideas` after each change he
  approves (he likes to try things right away), and undo with a revert commit, not a force push.

## Architecture

### Render pipeline (the mental model)

```
URL query string  ──parse──►  grooveData  ──►  ABC notation ──► SVG  (abc2svg)
   (urlSerialization)         (the contract)   (abcNotation)
                                   │
                                   └──────────►  MIDI file   (midiFile + jsmidgen)
```

`grooveData` is the central data contract (js/grooveData.js: `GrooveData`
@typedef + pure `createGrooveData()` factory). Everything flows through it.

### The three top-level objects

- **GrooveUtils** (`js/groove_utils.js`) — shared core engine. Owns URL↔grooveData,
  ABC + MIDI generation (delegates to the pure modules below), MIDI playback,
  tempo/swing, note-array math. Used by both the editor and the embed viewer.
- **GrooveWriter** (`js/groove_writer.js`) — the interactive **editor** controller:
  the clickable note grid, menus/popups, undo/redo, permutation practice modes,
  hotkeys. Instantiated in `js/main.js` for `index.html`.
- **GrooveDisplay** (`js/embedPlayer.js`) — read-only **embed** renderer
  (used by the `GrooveEmbed*.html` / `grooveDBTest*.html` pages, and by every lesson on mikeslessons.com).
  `js/groove_display.js`, the address pages have loaded it from since 2015, is now a small **plain script** (never add
  an import or export): those lessons load it with a plain `<script>` tag and call
  `GrooveDisplay.AddGrooveDisplayToElementId(...)` at once, drawing into the lesson page itself, with no frame. It has
  the old functions from the start, brings in the module and draws once its libraries are loaded
  (`librariesLoaded`). Our own pages import `embedPlayer.js`. An element of the page's own gets the classes
  `GrooveDisplay inPage` (the compact look, with all of the music showing and no scrolling space). The page has styles
  of its own for every button, label and text box: `count.css`'s rules all start from `#countScreen`, and `player.css`
  resets what reached in; our palette's blue, green and red are `--gs-*`, as that site has `--blue` and the rest too.
  It changes lessons without loading a page, so the space bar lets go of players that are gone
  (`forgetRemovedPlayers`). `tests-e2e/lesson-page.html` is such a page (`lesson-page.spec.js`).

### Module map (`js/`, ours — everything else in `js/` is vendored, don't lint/edit)

Pure / low-coupling core (extracted from the two big files, imported back):

- `constants.js` — all `constant_*` values (ABC tokens, MIDI numbers, grid colors).
- `musicMath.js` — pure time-signature / note-scaling math, including the subdivision families:
  `isTripletDivision`, `oddTupletSize` (5 / 7 / 0) and `fullGridDivision` (see "Full-size grids" below).
- `noteArrays.js` — note-array ↔ tab/ABC conversions.
- `grooveData.js` — `GrooveData` typedef + factory (see above).
- `urlSerialization.js` — URL ↔ grooveData (fully pure; instance flags passed via a `config` arg).
- `midiFile.js` — grooveData → MIDI (takes a GrooveUtils `gu`).
- `abcNotation.js` — grooveData → ABC (takes `gu`).
- `browserInfo.js` — user-agent / touch / phone probes. On touch devices a tap on a note toggles it, as a click does, and a
  double tap (second tap on the same note within 300ms) takes the first back and opens the note's menu (`noteLeftClick`,
  `handledAsDoubleTap` in groove_writer.js; a tap's preview sound waits those 300ms, so a double tap makes none;
  `#musicalInput` has `touch-action: manipulation` so it doesn't zoom). (Advanced Edit, which made every tap open
  the menu, was removed before release: Mike's choice, the double tap does it.)
- `permutations.js` — pure permutation-mode note-array generators (+ kick-array merge/filter), and the
  `&PermOpts=` code for the ticked permutation options (`encodePermutationOptions` / `decodePermutationOptions`).
  Links carry the permutation mode as `&Perm=kick|snare|hhfoot` (`grooveData.permutation`; `hhfoot` = the Hi-Hat Foot permutation, "stepped hats" in the code, the kick's
  patterns on the hi-hat foot, keeping the user's kicks: `get_stepped_hats_permutation_array`; while it is on, the grid
  hides the user's own hi-hat foot notes but keeps them: `applySteppedHatsGridLook`), plus `&PermOpts=` only when the
  options differ from the menu's defaults; both are left out of embed (`display`) links. The editor applies them
  on page load and undo/redo, not when a groove is picked from the library. The options panel's **Edit Groove** button
  (`permutationEditGroove`) turns the mode off; each mode's ticked options are remembered
  (`class_permutation_options_by_type`, per straight/triplet grid) and come back when it is chosen again, until a
  different groove or a template is loaded.
- `viewHtml.js` — pure HTML string builders (staff container, permutation-options menu, the note/row-label context menus that `main.js` fills into `#noteMenusSlot`).
- `hamburgerMenu.js` — the top-bar hamburger menu and its dialogs (Groove Info, ids `grooveSetup*`, whose subdivision
  row hides while the sidebar shows; Auto Speed Up): open/close,
  staged Done/Cancel, and mirroring GrooveWriter state into the dropdowns. Markup lives in `index.html`,
  styling in `css/nav.css`. On computers its cascading items also open their submenus when the pointer rests on them
  for 150ms (`addSubmenuHover`). Its Templates submenu (edit mode) calls `GrooveWriter.startBlankGroove(n)`: a blank
  groove of 1 / 2 / 4 / 8 / 12 / 16 measures keeping the time signature and subdivision (permutation mode off; the old
  groove's title and comment cleared, the author kept; undoable).
- `sidebarNav.js` — the time signature + subdivision sidebar (`#divisionSidebar`, edit mode; hidden at 900px wide or 500px tall and below;
  slim, 96px, each choice its fraction over a small label, so the notation gets the room; all CSS in `modern.css`):
  1/8, 1/8 triplets, 1/16 and 1/16 triplets are the big tiles; the rest (quints, septs,
  1/32, Custom; Mix only while an old link's groove uses it) sit in `#sideMoreGroup` behind
  the **More** button (`#sideMore`, open state remembered in `localStorage` `gsSideMoreOpen`), and the selected one
  always shows even while it is closed. Its buttons call `changeDivision`; it keeps no state, mirroring the `buttonSelected` / `disabled` classes
  groove_writer.js keeps on the `<option id="subdivision_*">` elements and `#timeSigLabel`. Its time
  signature tile opens Groove Info (wired in `hamburgerMenu.js`).
- `countScreen.js` — the full-screen count (the expand button after the metronome Options, `#countScreenButton`;
  `initCountScreen` in main.js after `runsOnPageLoad`): the beat being played as one giant Roboto Mono number, a dot
  per beat (beat 1's green), a 1/4 · 1/8 · 1/16 click switch at the top (`setMetronomeFrequency`), TAP (amber,
  `--ml-tap`) / - / BPM / + / play-stop, evenly spaced (the BPM box is three digits wide), a click volume slider
  (`#countScreenVolume`, the Options' Click volume: above the controls, upright at the right edge on short screens), a tap in the middle of the screen starts and stops (`.countTap`, not the outer tenth of each side), a tap on the tempo opens a number pad for a new one (`js/tempoPad.js`, Mike's pick over a slider; its own pad, as an iPad's keyboard would cover the tempo), Esc or the X to close. It plays the groove with the click
  (opening turns the metronome on at 1/4 if off, closing turns it back off). The beat comes from the player's note
  events (`GrooveWriter.countScreenNotePlaying`, called from the `notePlaying` callback) through the pure
  `beatAtPercent(percent, barsInPass, beatsPerBar)` (`GrooveWriter.countScreenState` gives the bars in one pass, as
  `hilight_note` counts them); `tapTempo` averages the last taps. Uses the Fullscreen API and a screen wake lock where
  the browser has them, but goes its own way in Chrome on an iPad (`js/countOnPage.js`): that Chrome puts its hidden bars' room back seconds into full screen, an empty band in which nothing can be drawn, so the whole page goes full screen, the count a part of it, in the place on the screen it opened in; and on closing it leaves the page about 105px too high, so the page is put back for 2.5s. Found out on Mike's own iPad (nothing here can show it: have him check any change). Beside another app, and on iPhones, the count just fills the page. On tablets (`pointer: coarse`, over 700px wide) the click switch, the tempo and the click's volume share one row along the bottom (Mike's pick), the time signature and the X in the top corners, so the number has the height. Styling in
  `count.css`. A page has one (`createCountScreen`), opened for whichever player asks (`CountPlayer`; the editor's is the
  GrooveWriter: `initCountScreen`).
- `customMeasure.js` — the **custom measure** (Mike's design, option A; it took Mixed Division's place): every
  beat its own subdivision, 1 to 8 notes a beat (1/4, 1/8, 1/8 trip, 1/16, quints, 1/16 trip, septs, 1/32). Each
  beat is stored on the 32nd-note grid (Div=32, eight places a beat) using its first n, so measures keep one length
  and only what depends on time reads the pattern: links `&Div=Custom&SubDiv=4536` (one pattern, "Same in every measure")
  or `&SubDiv=|4536|4448|` (one per measure; Lou's format: `Div` is always there, `SubDiv` only with
  `Div=Custom`; the ones from before, `Div=32&Beats=4536` and `Custom=32&SubDiv=4536`, are still read), x/4 only (`parseCustomBeats` / `customBeatsUrlValue`, read in
  `urlSerialization.js`); `grooveData.customBeats` / `customBeatsSame`. Pure helpers: places in time (840ths of a
  beat, `customPlaceInTime` / `customIndexAtTime`), Mike's counts (`customCount`: 1 e & a, 1 & a, 1 e & a ga,
  1 & a 1 & a, 1 & a 1 & a ga, 1 e & a 1 e & a), and even steps for playback and the playing highlight
  (`customStepsPerBeat`, lcm of 4 and the beats' counts; `spreadCustomMeasure`). The sheet music
  (`snare_HH_kick_ABC_for_custom` in abcNotation.js): straight beats spread onto their beat's eight 1/32 places and
  written as regular measures do, tuplet beats as `(3:2:3` / `(5:4:5` / `(6:4:6` / `(7:4:7`, an empty beat a
  quarter rest, a lone note on the beat a quarter note, 1/16-triplet beats on 1/8-triplet places as 1/8 triplets
  and on the 1 and & as two 1/8 notes; every beat one quarter long in every voice. Playback
  (`MIDI_from_HH_Snare_Kick_Arrays`' `customPattern`): the measure spread onto even steps, so every beat is 128
  ticks and the 1/8 and 1/16 clicks (and Mike's count) stay in time; no swing. The editor (groove_writer.js:
  `class_custom_beats` / `class_custom_same`, `changeToCustomMeasure`, `applyCustomBeats`, the note memory's
  `memoryPlaceOf` and `notesFromMemory(..., patterns)`) hides each beat's unused places (`.customUnused`,
  viewHtml.js `spotClass`), and puts a label over each beat (`beatLabelsRowHTML`; note-wide `.beatLabelSpot`s, so
  it lines up at every size) that opens `#beatChooser` (`beatLabelClick`, `customBeatChoose`,
  `customSameToggle`; two pills like the click and kit pills; Esc closes). The label spots have the note rows'
  spaces between them (a note's step is its width and a space), and `placeBeatLabels` then nudges each label over
  the middle of its beat's notes (a zoomed grid rounds the spaces differently). Each measure has its own pattern unless
  "Same in every measure" is ticked (Mike's choice: off by default, as a second measure may want other subdivisions;
  a link records it by its form: `SubDiv=4536` ticked, `SubDiv=|4536|4448|` not). Switching to Custom starts from the
  subdivision's own count in every beat; a new measure copies the last; a time signature in x/4 keeps the
  patterns (a new beat copies the last one), elsewhere 1/16. Row menus, the R key and copy / paste skip unused
  places and go by the beat (a pasted beat brings its subdivision). On any screen, a custom grid wider than the card
  shrinks to fit (`fitCustomMeasureToScreen`: an inline zoom on `#measureContainer` from the card's real overflow,
  add-measure button included, down to 0.6; past that it scrolls, as 1/32 does). Mixed Division (Div=48) still opens from old
  links: its tile (`#sideDivision48`) shows only while selected, and its Groove Info option waits in a hidden
  `#retiredSubdivisions` list until then (hamburgerMenu.js `placeMixedDivisionOption`).
  `tests/groove_utils/custom-measure.test.js`, `ui.spec.js` ("custom measure").
- `gridHelp.js` — help with the note grid that stays out of the way (`initGridHelp` in main.js): on computers
  (`(hover: hover) and (pointer: fine)`) hovering an empty note gives it the class `previewNote` (a faint fill,
  CSS only: the grid is read from the parts' inline colours, so a preview is never a note), and resting 700ms
  shows a tip (`#gridTip`, "Click to add · Right-click: ...") until the user has right-clicked a note once
  (`localStorage` `gsKnowsNoteMenu`); a "?" in the grid card's corner (`#gridHelpButton`; not on phones held sideways, Mike's choice) opens a short legend
  (`#gridHelp`, mouse or touch wording; centred on short screens). Styling in `modern.css` ("Note grid help"). On
  computers its last line, **Keyboard shortcuts** with an arrow (pointing left, as the main menu's), opens them.
- `shortcutSheet.js` — the keyboard shortcuts in a dialog over the groove (`#shortcutSheet`; Mike's pick, option A), opened by
  that line or the ? key, with the keys of the computer it is on (Cmd on a Mac, Ctrl elsewhere).
- `playerAlign.js` — lines the player bar up with the top bar (`initPlayerAlign` in main.js, after the player is
  built; computers, with the sidebar showing): BPM and SWING start under the CLICK group's OFF button and the sliders
  run to the hamburger menu button's right edge (the cards' right edge too). Measured on load, font load, resize and
  top-bar size changes, so fonts can't throw it off.
  The play button lines up with the cards' left edge (`modern.css`, the player's 24px padding).
- `drumKit.js` — drum kit switching (Pop / Jazz / Rock / Pad; Pop is shown for the standard kit, whose id, files and
  links still say `standard`. Pad: Mike's practice pad in place of the snare, the standard kit's other sounds, for sticking and rudiments; with the Pad kit `<html>` has
  the class `padKit`, and the snare row and its menus say "Pad": `relabelSnareForKit`; the pad has every snare sound, Cross Stick included): `setDrumKit` loads `soundfont/kits/<kit>-ogg|mp3.js`
  on first use and swaps the sounds in place (the `reloadInstrument` patch below); `applyDrumKit` runs once
  MIDI.js is ready. The kit is `grooveData.drumKit`, in links as `&Kit=jazz|rock|pad` (left out for standard; an old `&Kit=pad2`, from when the pad had two sides, plays the Pad kit).
  UI: the top bar's DRUM KIT buttons and the hamburger menu's Drum kit item (`GrooveWriter.setDrumKit`). The embed
  player plays its link's kit too (`embedPlayer.js`: on load and whenever that player starts, since several embeds
  on one page share the one set of sounds). See `soundfont/kits/README.md`.
- `embedCountScreen.js` — the full-screen count on lesson pages (Mike's idea, "a major win for the students"): a button in
  the corner of the embed player's bar, after the g logo (his pick: where a video's is; four thin corners), opens the
  same count with that player's groove, and closing it gives the page back, still playing. In a frame there is a button
  only if the page allows full screen (`<iframe allow="fullscreen">`, which the Share box's embed code now has), and
  never in Chrome on an iPad there.
- `embedMetronomeOptions.js` — the embed player's metronome Options button (added by GrooveDisplay; the embed player
  is always the full one, no expand/collapse button, and its metronome starts on at 1/4 notes unless the link has
  `&MetronomeFreq=`, where `0` starts it off): a menu to pick the click's note value (1/4, 1/8, 1/16; picking one turns the metronome on, and the
  metronome icon's on/off then uses it via `GrooveUtils.metronomeFrequencyWhenOn`), Gap Click (see "Gap Click" below) and Auto Speed Up (+BPM every N
  minutes while looping, through the `loopWillReload` / `notePlaying` callbacks; pure math in `autoSpeedUpIncrease`).
  The embed player has the editor's look in a compact 52px bar (`player.css`, ".GrooveDisplay"): Montserrat (loaded by
  `embedPlayer.js`), exactly as wide as the drawn music (`matchPlayerToMusic` measures the staff after each render
  and resize; never under 330px), its layout following its own width by container queries (BPM and Swing on one row
  from 760px, stacked below; under 540px no labels or time, closer controls; at 430px or less, a phone held upright, no sliders and
  no g logo: BPM and Swing are two labelled boxes to tap and type in, Mike's pick, a tap selecting the old number:
  `makeTempoTypeOver`), a "swap" icon (two arrows) for reverse
  stickings, and the music capped at `100vh - 96px` tall so the whole player shows in the Share box's 240px embed
  frame at any width (`embed.spec.js`, "the compact player"): each line of music is capped, and a groove of more
  lines (one measure a line) scrolls in that space, the line being played scrolled into it
  (`keepPlayingLineInView` in groove_utils.js). A tap on the music opens the groove in GrooveScribe in a new tab
  (`target="_blank"`, https). On a page with several players, starting one stops the one playing, its button too
  (`soundingPlayer`, module level in groove_utils.js: the player whose groove the one shared MIDI player has).
  `GrooveEmbed.html` has a viewport tag, for when it is opened on its own on a phone.
- `embedFrame.js` — the editor inside another site's `<iframe>` (only then): posts `{type: 'groovescribe:height'}` to the
  page around it when the editor's height changes (measured from the content, so the frame can shrink back), and
  takes `{type: 'groovescribe:viewport', top, height}` back to put dialogs (`.navModal`) in the part of the frame on
  screen. The page's script is in `EMBEDDING.md`; `tests-e2e/embed-host.html` is a lesson page using it (the e2e
  test checks the two copies of the script match).
- `gridState.js` — the DOM grid **read** layer: per-cell state (`is_*_on`/`get_*_state`)
  and whole-measure array readers (`get32NoteArrayFromClickableUI`, `muteArrayFromClickableUI`).
  Reads the ambient global `document`; caller state injected via ctx/callbacks.

Entry/support: `main.js` (index.html bootstrap, wires `window.myGrooveWriter` etc.),
`grooves.js` (built-in groove library).

### Tests

- `tests/characterization/` — golden-fixture tests (`tests/fixtures/golden/`, written with `GOLDEN_UPDATE=1`) that pin permutations, staff/permutation HTML and every note/label menu action; run them before and after refactors.
- `tests/` — Vitest (jsdom). Subdirs per subject (`groove_utils/`, `groove_writer/`,
  `groove_display/`). Legacy source is loaded via `tests/helpers/` shims. See `tests/README.md`.
- `tests-e2e/` — Playwright (Chromium). `golden-master.spec.js` snapshots SVG+MIDI for a
  groove corpus; `fixtures.js` blocks non-localhost requests for hermetic runs.

## Conventions & gotchas

- **Adding a new `js/*.js` ES module:** add it to the module-files list in
  `eslint.config.js` (else "import/export only allowed with sourceType: module").
  App source is otherwise treated as classic scripts. `tsconfig.json` `include` lists
  only the big files; small modules are checked transitively.
- **Native modules run deferred**, so parse-time `document.write` is gone — DOM is built
  in `main.js` / inline module scripts. Use `import.meta.url` (not `document.currentScript`,
  which is null in modules) for locating the script's own path.
- Extraction pattern used throughout: move code to a new module, leave a **same-name
  delegating wrapper** in the original file so call sites stay untouched; verify byte-identical
  output via the golden master.
- Grid state is read back from **rendered CSS color** — the note setters (still in GrooveWriter)
  paint a cell, the `gridState` readers compare its color against the shared
  `constant_*_on_color_rgb` values in `constants.js` (setters paint the hex form; the browser
  normalizes it to rgb on readback).
- **No `:has()` over inline styles** (`:has(.x[style*=...])`): Chrome then restyles everything under the
  `:has()` element on any inline-style change inside it, and the grid changes inline styles all the time
  (each beat's highlight in playback restyled every row of every measure). State the CSS needs comes from
  classes groove_writer.js sets from those styles: `hatMarksShown` (`#musicalInput`), `tomsShown` (`#musicalInput` and each
  `.notes-row-container`), `kickRowHidden` / `snareRowHidden`, `hasHiHatFoot` (`syncGridStateClasses`,
  `set_kick_state`) and `sidebarShown` on `body` (`syncSidebarShownClass`). `tests/theme.test.js` rejects
  such a `:has()`; `ui.spec.js` ("note grid state classes") checks each class matches the old selector.
- **`MIDI.js/js/MIDI/Player.js` is vendored but carries a GrooveScribe patch** (marked "GrooveScribe patch" in
  the file): the next loop pass is scheduled on the audio clock ~250ms before the current one ends, and each
  fired note removes its own entry from the event queue (not `shift()`). Without them a late timer on a busy
  phone shifted every repeat and left a note that Stop could not silence. `tests-e2e/playback.spec.js` guards
  both; re-apply the patch if MIDI.js is ever updated. **`MIDI.js/js/MIDI/Plugin.js` carries one too**:
  `MIDI.WebAudio.reloadInstrument(instrument, callback)` re-decodes `MIDI.Soundfont[instrument]` and swaps all
  its buffers at once (drum kits, `js/drumKit.js`; calls run one after another, each told if its own sounds went in); `tests-e2e/ui.spec.js` ("drum kit") guards it. Its WebAudio
  `noteOn` also reads `MIDI.noteVolume[note]` (0 to 2) to scale one note's loudness: the metronome Options' **Click
  volume** slider (editor and embed player; `GrooveUtils.setMetronomeVolume`, 5-200%) sets it for the two click notes,
  so the click changes at once, apart from the drums, without touching the MIDI file. **Volume** (above it in the gear menu, editor and
  embed player; Mike's pick, option A; the click's slider is labelled just "Click", and the gear menu is 290px wide for longer sliders): the whole player, drums and click together, 0-100%, so it can be matched to
  other audio on the device: `GrooveUtils.setPlayerVolume` sets MIDI.js's master volume (`MIDI.setVolume`, 0-127),
  kept in `localStorage` (`gsVolume`, shared by the editor and embeds) and applied once MIDI.js is ready.
- **Stylesheets (`css/`):** `theme.css` (colours), `player.css` (the MIDI player + sheet-music display; used by the
  editor _and_ the embed pages), `editor.css` (the editor page: frame, note grid, popups, share box, print),
  `nav.css` (top bar, hamburger menu, dialogs, popup menus), `info.css` (About / Help), plus the tiny
  `grooveDB_authoring.css` / `groove_debug.css`, and `modern.css` (the MikesLessons.com look: restyles the
  editor's top bar, player bar, cards, note grid, menus and dialogs; colours from its `--ml-*` roles in theme.css), and
  `count.css` (the full-screen count, in the editor and on lesson pages).
  Load order in `index.html`: theme, editor, player, nav, modern, count.
  Embeds load theme + player + count (via `embedPlayer.js`). `tests/theme.test.js` fails on an unused stylesheet.
  Popup menus opened from the hamburger menu / metronome Options carry the class `navMenu`.
  Dialogs are `.navModal` (open while they have the class `open`; `hamburgerMenu.js` closes them on Done / Cancel /
  backdrop): Groove Info, Auto Speed Up, Share Your Groove (`#fullURLPopup`) and the message box (`#messageModal`).
  A popup menu closes through `document.onclick`, armed 100ms after it opens (`showContextMenu`); a choice made sooner
  closes it through `menuJustOpened`, and closing a menu cancels that timer (it used to close the next menu opened).
  Show a notice with `showMessage(title, text)` in groove_writer.js, not `alert()` (it falls back to `alert()` on a
  page without the box, as in the unit-test fixtures).
- **Colours live in `css/theme.css` only.** Our stylesheets contain no colour values: they use the
  variables defined there (a palette, plus role names such as `--page-bg`). Restyle by editing that file.
  Any page that loads our CSS must also link `css/theme.css` (embed pages get it from `embedPlayer.js`).
  `tests/theme.test.js` enforces both. Colours painted by JavaScript (the note grid, logo SVG) are not CSS.
- **Full-size grids (straight / triplet / quintuplet / septuplet).** Notes are stored on one of four full-size
  grids, scaled from the subdivision shown: 32 per 4/4 measure for straight divisions (4, 8, 16, 32), 48 for
  triplets (12, 24, 48), 20 for quintuplets (Div=20: five 1/16 notes per beat) and 28 for septuplets (Div=28:
  seven per beat); the odd tuplets are x/4 time only. `fullGridDivision(division)` returns the grid; use it
  rather than `usingTriplets() ? 48 : 32`, and `oddTupletSize(division)` for the odd-tuplet family. Changing
  subdivision shows every note written that the new division has a place for, from a **note memory**
  (`class_note_memory` in groove_writer.js: the notes at 840 places per quarter note, which every division divides).
  So 16ths -> 8th triplets shows the beats, and back to 16ths brings the whole 16th groove back, with any edits
  made meanwhile. Undo/redo keep each step's memory (`class_note_memory_by_url`); adding/removing measures carries
  it along; a new time signature (`applyTimeSignature`) keeps each measure's notes in place, reading them before
  the signature changes (`noteMemoryInTimeSignature`): a shorter measure loses those past its end, a longer one
  gains empty space (Mike's report: notes used to stretch or slide across the bar lines); loading a groove, Clear and Templates drop it; it is not saved in links. The bare editor (a link with
  no notes in 4/4, 1/16 notes, one measure; also the g logo) opens on a **starter groove**
  (8th-note hats, all normal strokes (Mike's choice; every other one used to be an accent), snare on 2 and 4, kick on 1 and 3; other links without notes open blank:
  `withBlankGrooveIfNoNotes`). The starter groove carries across subdivisions like any written groove (Mike's
  choice; it used to open other subdivisions blank until a note changed). The odd tuplets share
  one ABC writer (`snare_HH_kick_ABC_for_odd_tuplets`: one `(5:4:5` / `(7:4:7` per beat; `%%tuplets 1 0 2` hides
  the brackets on the stickings voice), MIDI steps rounded per beat from the running total (26/25 and 18/19,
  exactly 128 per beat), counts "1 e & a ga" / "1 & a 1 & a ga", and no
  swing, permutations or offset metronome click.
- **MIDI times are whole ticks** (128 per quarter note). jsmidgen drops the fraction of every delay it
  writes, so never feed it a fractional step: `midiFile.js` gives triplet places (128/12 = 10.666 ticks),
  quintuplet places (128/5 = 25.6 ticks) and septuplet places (128/7 = 18.29 ticks) whole-tick durations from
  the rounded running total (11, 10, 11, ...; 26, 25, 26, 25, 26; 18, 19, 18, 18, 19, 18, 18), which keeps
  every beat exactly 128 ticks. Swing does the same: each swung pair takes whole ticks from the rounded
  running total (`swungTime`), so a swung beat is exactly 128 ticks (an odd bar's last note, as in 3/8 or 5/8, has no partner and plays straight, so
  the bar keeps its length); and swing moves the smallest notes the
  groove uses (a 1/16 groove with only 8th notes swings its 8ths: `notesAreAllEighths`, in both MIDI builders;
  `tests/groove_utils/swing.test.js`). Every bar is exactly a bar long too: `MIDI_from_HH_Snare_Kick_Arrays` ends each bar
  with a full-length blank note, and `endMidiTrack` (called once by both MIDI builders) shortens only the file's last
  one by the tick the player's leading blank takes. `tests/groove_utils/triplet-midi-timing.test.js`
  and `tests/groove_utils/quintuplets.test.js` (quintuplets and septuplets) decode the MIDI to check it.
- **Gap Click** (metronome Options, editor and embed player): bars of click, then bars without, across loop
  passes; the editor's submenu picks the pattern (`setMetronomeGapClickPattern`: '1+1', '2+2', '3+1'; the embed
  player uses 1+1). On computers (`(hover: hover) and (pointer: fine)`) the Gap click and Offset click submenus also
  open when the pointer rests on their item for 150ms (`setupMetronomeSubmenuHover`); taps and clicks still work. A submenu
  opens to the gear menu's left if there's room, else its right, else below (`metronomeSubmenuSide`), and the items'
  arrows point that way (Mike: the arrow shows the way it opens; `pointMetronomeSubmenuArrows` sets `data-opens` as
  the gear menu opens, read by `nav.css`): in practice right, and down on a phone held upright. The main menu's
  submenus open to its left, so its arrows point left. `MIDI_from_HH_Snare_Kick_Arrays` writes one bar per call and counts them on the track (`gsBarCount`);
  `GrooveUtils.isMetronomeGapBar` marks every other bar of the file, whose clicks become
  `constant_OUR_MIDI_METRONOME_SILENT` (note 120: no kit has a sample for it, so nothing sounds, but the player still
  reports it and the beats light up as usual; downloads, `general_MIDI`, leave them out). A groove's bars (or permutation
  sections) are written into the file as many times as whole cycles need (`metronomeGapClickPasses`: the cycle over
  gcd(bars, cycle), e.g. four times for a 1-bar groove with 3+1; in both MIDI builders), so the file loops as it is: rebuilding the MIDI every pass made the bar lines
  land up to ~20ms late. `GrooveUtils.midiFilePasses` (from `noteMidiFileBuilt`, picked up by `loadMIDIFromURL`)
  folds the player's percent-complete back to one pass for the highlights, and counts repeats per pass.
  `tests/groove_utils/metronome-gap-click.test.js` decodes the MIDI to check it. Not saved in links.
- **A click on a note** adds a normal stroke on every row, the snare included (`onState` in `INSTRUMENTS`,
  groove_writer.js; Mike's choice, the snare used to start as an accent); accents and the other strokes are in the
  note's menu. A computer's double click on a snare or hi-hat note makes it an accent (Mike's choice: one click normal, another
  off, a double click accent, which is all it sounds: a click there waits 200ms to sound its stroke, and the second click's press drops it; `handledAsDoubleTap` takes the first click back, by `pointerType`, so a mouse on a touch
  laptop counts; the kick's, toms' and stickings' double clicks stay two clicks; touch devices' double tap still opens the menu). The
  starter groove's snares on 2 and 4 are still accents.
- **The hi-hat's bar grows** (Mike's idea): it is the size of the other rows' bars, its symbols and name in the middle, until a
  hi-hat in any measure has a mark over it (accent, open, closed). Then every measure's grows upward, in 0.15s, to
  hold the marks with room over them, and shrinks back with the last one. Only the bar changes: the notes never move.
  `#musicalInput.hatMarksShown` (`syncHatMarksClass` in groove_writer.js, from the marks' inline colours) and
  `modern.css`; the marks are smaller with the toms shown and on phones, whose bars are slimmer. The Stickings row
  keeps clear of the grown bar.
- **Muted rows** (a row label's Mute, per measure: `muteInstrument`, whose `unmute*Button` shows while its inline
  style is `display: inline-block`) end with a quiet grey speaker-off icon (`MUTE_ICON` in `viewHtml.js`, an inline SVG
  in the text colour; click to unmute), and the muted row's notes fade to 28% (`modern.css`, "Muted rows", by the class `rowMuted` that `muteInstrument` puts on the row's container).
  Mike's pick over the old red "no" sign. The Tom1 / Tom4 / Snare / Kick buttons are left unclosed in the markup, so the
  row's `end_note_space` sits inside them, as it always has: keep that, or the rows' widths change.
- **The title block** (sheet music, print and downloads; Mike's design): a bold title at the left with the author at
  the right of its line, in grey, and the comment under the title in grey (sizes 24 and 15: the golden ratio), in the
  device's own font (`system-ui`). A cursive author's name (Dynalight, commit 5588d7f) was tried and taken back out: Mike
  found it confused the page's simplicity. abc2svg lays it out from `%%titleformat` (`get_top_ABC_BoilerPlate` in `abcNotation.js`); its font names go into
  the SVG's CSS as they are, so they carry the grey (`;fill:`) and the comment's size (`;font-size:`, its line spaced
  by the title's size). abc2svg can't measure text, so widths are guessed from the letters: when the title and the
  author won't share a line, the author goes on the comment's line; a title wider than the music shrinks to fit, the
  author and the comment with it.
- **The staffs** (Mike's picks, from his Page Builder; `js/staffLayout.js`, `centredStaffs`, called by `drawSheetMusic` in
  groove_writer.js for the editor, print and the downloads): the notes sit midway between the time signature (the clef, on
  the lines after the first) and the closing bar line, the same small room (`ROOM`, 18 units) before the first and after
  the last, and the staff's lines are a hair thinner. abc2svg can't be asked for that, so the music is drawn a few times at
  other page widths (lines alike share a drawing), the notes moved to their start and each staff ended where it was; the
  title block, legend and a permutation's short last line stay put. (An earlier try, commit c77dccc, had as much room after
  the last note as from the staff's left edge to the first: Mike found it left too much empty space at the right.) A last note longer than the
  others (a quarter note after 1/32 notes) has room of its own before the bar line (Mike's report; `roomOfItsOwn`: abc2svg's
  spacing, the square root of how many times longer it is, less where the line is too busy). Even notes, and 1/16 notes
  that end on an 1/8 note, stay centred. In the
  editor the staffs keep their size; **print and the PNG / SVG downloads** have Mike's (`PAPER_STAFF_WIDTH`, 512 units:
  6.5in wide and 0.305in tall on a letter page, 1in side margins), drawn on their own: `#printTarget` is filled as the
  page is about to print (`beforeprint`) and emptied after. The embed player only got the smaller stickings (the bigger
  staff cut off a phone's second line). `tests/staffLayout.test.js`, `ui.spec.js` ("the staffs on screen and on paper").
- **The sticking letters** (a click steps R, L, R/L, K for the kick (Mike's request; `K` in links), the count, off) are in the title's font, the device's own, at medium weight
  (Mike's pick: option A, one weight lighter than semibold; they were Times, the "drum-book" serif), in the sheet
  music (`STICKING_FONT` in abcNotation.js, `%%gchordfont`, size 13, Mike's pick: 16 was a little imposing; the weight rides after the name, `;font-weight:500`) and
  the grid's Stickings row (`modern.css`, `.sticking_right` ...). The rest of the note area keeps Times (the ghost
  note's brackets, the ride's R).
  A spot without a sticking isn't written in the ABC: as a blank one it took a place on the staff, and a quarter note among
  1/32 notes got the room of eight of them in the editor (the embed player's links never had them).
- **Two measures on a line** in the editor, in every subdivision (Mike's choice: 32nds, septuplets and Mixed
  Division used to get a line per measure; groove_writer.js lays out its own lines), with `%%maxshrink 1` so busy
  lines squeeze their notes rather than wrap (a line that already fits looks the same). Septuplets on the smallest
  phones, or a line with a note on every 1/48, can still wrap. The embed player keeps one measure per line
  (`create_ABC_from_snare_HH_kick_arrays`, given whole 32-place measures); changing it would re-flow every
  embedded groove on Mike's lesson pages.
- **Mike's count** (gear menu, editor and embed player; `js/mikesCount.js`): Mike's own voice says the beat
  numbers ("1, 2, 3, 4") in place of the click on each beat. The count-in is always in his voice, Mike's count
  chosen or not (Mike's choice): the editor loads his numbers quietly 1.5s after its sounds (`mikesCountForCountIn`,
  so the first count-in has them; turning Count in on also asks, `prepareMikesCountForCountIn`), and it clicks only
  until they are loaded (`mikesCountLoaded`); with 1/8 or 1/16 chosen the click fills
  in between (Mike's picks: he first had every syllable, "1 e & a", then chose the beats only). Kept on the device
  (`localStorage` `gsClickSound`: 'voice' / 'click'). His numbers 1-15 are notes 78-92 (`constant_OUR_MIDI_VOICE_1`),
  in their own soundfont, `soundfont/count/mike-mp3.js` (`MIDI.MikesCount`; one light MP3 for every browser, 64 kbps,
  about 53 KB, which starts on the same sample as the WAV), built by
  `soundfont/NewDrumSamples/build_count.py` from `Mikes Count WAV/1.wav`...`15.wav` (cut from his recording, best
  take of each, trimmed to start at most 60ms before the vowel, levelled to the beat-1 click). The embed player loads it only when
  chosen; it is added to the kit playing (`addMikesCountTo`, also in `drumKit.js` for kits loaded later); until it is
  decoded the click plays (`useMikesCount`, asked by `voiceNoteForBeat` in midiFile.js). Not with an offset click,
  and never in a downloaded MIDI file (notes 78 on are other drums in General MIDI). The Click slider sets it too.
  `tests/groove_utils/mikes-count.test.js`, `ui.spec.js`.
- **Copy and paste a beat** (Mike's shortcut; `copyBeat` / `pasteBeat`, `noteShortcut` in groove_writer.js):
  Ctrl+C (Cmd+C) copies the beat of the note last clicked (`class_last_note_id`; a beat is the time signature's
  top number's share of the measure), every row of it as it looks (each cell's parts' styles: accents, flams,
  stickings and all); each Ctrl+V pastes it on the next beat, on into the next measures, and after the last beat
  on beat 1. One paste is one undo step. Text selected on the page is copied as usual; a paste after a subdivision
  change does nothing (a different grid). `ui.spec.js` ("copy and paste a beat").
- **The note keys** (Mike's shortcuts; `NOTE_KEYS` / `noteKeyStep` in groove_writer.js): on the hi-hat row H (a
  hi-hat), O (open), R (a ride), B (the ride's bell) and C (a crash); on the snare row S (a snare), A (an accent) and
  G (a ghost note); on the kick row K (a kick) and F (the hi-hat foot). Each press puts its note on the
  spot after the last note written, on any row, by a key, a click, a note's menu, a sweep or a paste (Mike's rule: "the
  next note after what they have written so far"; the rows used to keep places of their own), starting on 1; Shift with
  the letter skips a spot, leaving it as it is; after the last spot of the groove it starts on 1 again. A note taken off
  puts the place back on its spot, a sticking leaves it alone, and undo / redo bring back each step's place. The place
  (`class_writing_place`) is kept in time, so it holds through a new subdivision, a custom beat's change or an added
  measure; a new groove, a blank one and Clear start on 1 (`startNoteKeysOnOne`). K and F keep each other on a spot
  (`putOnKickRow`). Each press is one undo step; not with Ctrl / Cmd / Alt (so Ctrl+C still copies and the browser's
  shortcuts work), while typing in a box or in a permutation mode. `ui.spec.js` ("the note keys").
- **The help page's keyboard shortcuts** open with Mike's shortcut sheet (the picture he approved: Write notes,
  grouped by drum row, beside Play and Edit, Mac keys under each where they differ), built into the page rather than pasted in as an image, so
  it stays sharp and stacks into one column on a phone (`.keySheet` in `info.css`, markup in `gscribe_help.html`). It took the place of the old written table (Mike's choice); a new
  shortcut goes in the sheet, and in the editor's own list (`shortcutSheet.js`).
- **Text on the sheet music:** `escapeTextLine` (abcNotation.js) writes a `%` as `\%` and a `$` as `&#36;`, since abc2svg takes
  them as a comment and a font change ("100% Funk" was drawn as "100").
- **Old links must keep working** (Mike), and he wants that tested with every change. `tests/old-links.test.js` (in
  `npm test`) has the 2021 version's own link reader (`0a6b897`, kept untouched in `tests/fixtures/old-links/`) and
  today's read 3,000 links: Mike's own, every one in that version's pages and library, and made-up ones, all different, in
  every subdivision, time signature and note letter it had. `tests-e2e/old-links.spec.js` opens some in the editor and
  the embed page. If one fails, fix the app: never change the 2021 reader or drop a link. The one known difference: a
  time signature whose / an app wrote as `%2F` was read as 4/4 in 2021, and is now read as made. For the launch, the site must answer at the
  old addresses, `/groove/`, `/gscribe/` and `/groove/GrooveEmbed.html` (or redirect them with everything after the `?`
  kept), and `/groove/js/groove_display.js` too: the lessons load the player from it (see GrooveDisplay above). **Publish
  the new version in a folder of its own, not over the old one**: that site's scripts are kept by browsers for 4 hours, the
  two versions share file names, and a mix of them draws nothing (tried on a copy of the site, Dec 30, 2026; so was every
  published lesson, all fine). It must be on the same address as the site, which reads the editor's link from its frame. One thing
  of the old site doesn't carry over: the old example pages, which moved to `html_examples_and_tests/`.
- **Links are read defensively** (the pre-release audit): the title, author and comment are one line each
  (`cleanTextLine` / `decodeLinkText` in grooveData.js: abc2svg runs a `%%beginjs` block in the notation as code, so
  a line break in a link could have run code on the page), a `+` is a space and `%2B` a plus, a broken `%` escape
  (a link cut short) is kept as text, an unknown `Div` is 1/16 and a time signature top that isn't a number is 4,
  and each start-up step in main.js runs on its own (`startUpStep`). Links keep
  up to 16 measures (`constant_MAX_MEASURES`, the longest template; the add-measure button stops there). Loading a
  groove (undo, redo, a link) lays the grid out again when its time signature or subdivision differs, even with as
  many notes a measure (3/4 and 6/8 in 1/16; 2/4 1/16 and 4/4 1/8). Groove Info adds a time signature its lists
  lack (1/4, 16/4 and up, x/2: links only) to them, so Done keeps it. Putting a groove in (`set_Default_notes`: undo, redo, links, the
  library) writes the link once, at its end (`class_loading_groove` holds back `updateCurrentURL` meanwhile), with
  the toms and stickings rows shown or hidden as the groove has them; a half-written step (new notes, old kit)
  left Undo stuck. View / edit mode is left out of the undo history (`Mode=view&` stripped). A run of tempo and click changes in a
  row is one undo step (`class_top_is_settings_change`, `withoutSettings`: a slider drag, Auto Speed Up's climb, the
  full-screen count turning the click on and off), and one that ends where it began is none. Swing is saved in the
  link like the tempo (`swingChangeCallback`, debounced), typed swing goes in 5s as the slider does, and the tempo
  is kept to the slider's 10-300 (`playableTempo`; Mike's request, for learning a groove one note at a time; it was 30; no number keeps the tempo). Swing is on or off by the
  subdivision (`doesDivisionSupportSwing(timeDivision)`), not the notes a measure. A permutation works on one
  measure: no add-measure button while one is on (`#musicalInput.permutationOn`), and a groove of more put in during
  one keeps its first measure. `ui.spec.js` ("pre-release fixes"), `url-serialization-extended.test.js`.
- **Spelling** (Mike's request) is checked by the browser itself, in every box whose words print (`spellcheck="true"`:
  Groove Info's title and comment); the author's name is left to the
  browser. It marks words only while their box is being typed in, and only if the browser's own spell check is on.
  The comment's box (`#tuneComments`, a textarea) starts two lines tall and grows with the text up to six, so a whole
  note can be proofread (Mike's pick); the comment itself stays one line (Enter does nothing, pasted breaks are spaces).
- **Row mutes** are kept through a rebuilt grid (a new measure, Undo, a new subdivision: `mutedRows` /
  `restoreMutes`; a removed measure's go, the later ones move up) and cleared when another groove is loaded or a
  template is chosen (`unmuteAllRows`); still
  not in links. **Show legend** is kept on the device (`gsShowLegend`). Downloads are named after the title
  (`downloadFileName`; the MIDI file through an `<a download>`). The kick row's "Hi-Hat foot on the &s" goes on each
  count's middle, or with an odd number of places a count (triplets, quintuplets, septuplets) the "&" nearest it
  (`andPlaceInCount`); a count of one place (x/8 in 1/8 notes) leaves the row alone. Linux and ChromeOS are told
  from Windows (`browserInfo.js`), whose Chrome prints from a window of its own.
- **Keys, app-wide:** the editor's shortcuts (`answerEditorKey` in groove_writer.js: the note keys, Ctrl+C / Ctrl+V, Ctrl+Z /
  Ctrl+Y, the arrows for the tempo; on a Mac Cmd+C / Cmd+V, Cmd+Z and Cmd+Shift+Z, `undoRedoKey`, but not Cmd+Y, the
  browser's history) do nothing while something covers the grid (`gridIsCovered`: a dialog, the
  full-screen count) or in a text box; in view mode only the arrows work (no editing). A focused
  slider's arrows move that slider only. Esc closes the top dialog (as its Cancel or close button would), the menu,
  or a popup menu (`initHamburgerMenu`). The metronome icon answers Enter only, so Space still plays / stops.
- **The space bar** plays / stops (a keyboard's play and stop keys too), except while typing in a box
  (`isTypingIn`). On a page with several players (Mike's lesson pages) it works the one last played or clicked on
  (`activeHotKeyPlayer`, module level in groove_utils.js: set by Play and by a click in a player's area,
  `setHotKeyArea`, which GrooveDisplay gives each embed); until then the one highest on the page (players finish
  loading in any order). One listener for the page (`onHotKey`). `tests-e2e/three-players.html`, `embed.spec.js`.
- **The playing note's highlight** on the sheet music is a box per written note (`anno_stop` in groove_utils.js,
  `rect.abcr`, id `abcNoteNum_<player>_<n>`); a grace note's box (a flam's or drag's) is joined to its note's as one
  box (`joinedBox`), since two boxes side by side left a thin gap between them (Mike's report).
- **Even beams** (Mike's rule): every beam on a line of music sits at the height of its tallest one. abc2svg places
  each beat's beam by that beat's highest note, so `evenBeamHeights` (abcNotation.js, called by
  `GrooveUtils.renderABCtoSVG`: screen, print, downloads and the embed player) raises the lower beam groups, grows
  their stems to meet them and moves the marks over them (accents, tuplet numbers, which sit in a translated `<g>`).
  The stickings are level already, over the tallest thing under any of them: they never move with one beat (that left
  "R L" over raised 1/8 notes 3px higher than their neighbours), only all together, as far as a raised accent under one
  needs (`stickingsShift`).
  Each line of music lines up on its own tallest beam. Each line is also a drawing (`<svg>`) of its own, already sized
  by abc2svg, that hides whatever passes its edges: the first has room to spare over its marks, the later ones don't
  (their accents were cut, everywhere). A line whose raised marks would pass its top edge is shown from a little higher
  up (`showFrom`: its `viewBox` starts at `0 -2`, say, not `0 0`) at the same size, so nothing around it moves or
  starts to scroll; the blank under its staff (at least 12 units) gives the room. Not `overflow: visible`: that still
  cuts them at the top of a scrolled embed and of a second printed page. `tests/groove_utils/even-beams.test.js`,
  `tests-e2e/marks.spec.js`.
- **The buzz stroke** is three slanted lines across the stem, on every note (Mike's request). abc2svg draws them so on
  a note by itself, but on beamed notes as flat bars hung from the beam: `evenBeamsOnOneLine` (abcNotation.js) takes
  those out and draws the slanted ones, as high over the note as on a note by itself. `tests/groove_utils/even-beams.test.js` ("buzz strokes").
- **Beams without a hi-hat** (snare-only or kick-only music) sit exactly as high as with one, in every subdivision (Mike's
  request); a crash or a buzz under a hi-hat still raises them further. `even-beams.test.js` ("beams without a hi-hat").
- **`js/abc2svg-1.js` is vendored but carries two GrooveScribe patches** (marked so in the file, both in
  `calculate_beam`): that lowest beam height, and a seventh entry in `min_tb`, its shortest stems, which a buzzed 1/32
  note needs (without it a beat of them had its stems turned over). Re-apply them if abc2svg is ever updated.
- **The exercise number** (Groove Info's Exercise number box, `#tuneExercise`: digits, up to three,
  `cleanExerciseNumber` in `grooveData.js`; `grooveData.exerciseNumber`; links `&Exercise=3`, left out when empty):
  white on a solid black circle under the comment (a pill for three digits; Mike's pick). abc2svg writes it as the A:
  field on a row of its own (`%%titleformat ..., A-1`, spaced by `%%infofont`, whose CSS carries `--gs-exercise`), and
  `drawExerciseNumber` (abcNotation.js, called by `GrooveUtils.renderABCtoSVG`, so screen, print, downloads and the
  embed player all have it) swaps that text for the circle. Templates clear it, with the title and comment.
- **Auto Speed Up (editor):** the tempo climbs by the amount over the interval to a goal (start + amount) and holds
  it (Mike: 80 to 90 over 2 minutes stays at 90); "Keep increasing after reaching the goal" (unticked by default)
  climbs on, up to 300. The goal survives a pause or a replay; a tempo change by hand, new settings or turning it
  on again (`restartAutoSpeedUp`) start a new climb (`metronomeAutoSpeedUpTempoUpdate` in groove_writer.js). The
  embed player's Auto Speed Up still only keeps increasing.
- **The top bar's buttons:** in place of the word CLICK, a metronome icon (`#metronomeLabel`, an old-school pyramid
  metronome drawn for GrooveScribe as an inline SVG, Mike's pick; not on phones, where the sidebar hides: Mike's choice), as tall as the
  click buttons (38px). It is a button (`GrooveWriter.metronomeIconClick`): with no click a tap turns on the 1/4
  click, with any click a tap turns it off; it is lit (blue, `.clickOn`) while there is a click. There is no OFF button (Mike's choice): 1/4, 1/8 and 1/16 turn the click on, and a tap
  on the lit one turns it off (`GrooveWriter.metronomeButtonClick`); with no click none is lit. They sit in one pill
  (`#clickPill`, Mike's design: a dark track, the chosen one blue, a thin line between two unchosen ones; its buttons
  lose 3px of padding above and below, so it is as tall as the round buttons). In a triplet subdivision there is a
  fourth, **Trip** (Mike's pick over "1/8T"), between 1/8 and 1/16: a click on every 1/8-note triplet, the two between the
  beats quieter, as the 1/16 click's are (`constant_TRIPLET_CLICK`, 12; links `&MetronomeFreq=12`). It is in the
  full-screen count and the lesson player's gear menu too, and only in triplets everywhere (`syncTripletClick`; another
  subdivision chosen while it is on, or a link that has it without triplets, gets the 1/8 click:
  `metronomeFrequencyInDivision`). The 1/8 click in triplets is still the "&", between the second and third triplet, as
  old links have it, and the 1/16 click is every 1/16-note triplet. `tests/groove_utils/triplet-click.test.js`, `ui.spec.js` ("the click on triplets"). They share one slim
  width ("1/16", 1.8em, plus 12px a side); the drum kits (Pop, Jazz, Rock, Pad; Standard was renamed Pop) share
  theirs ("Rock", 2.6em, plus 16px a side), in a matching pill (`#kitPill`, Mike's pick), the playing kit blue. On phones held sideways (500px tall or less, from 640px
  wide) the kit pill is back on the top line right after the full-screen button, at the click pill's phone size and without its
  label (Mike's pick), after the full-screen button; held upright it stays hidden (the kit is in the menu). The click options button is a round gear (Mike's pick over the word
  Options: an inline SVG drawn with the metronome icon's thin lines, `.gearIcon`; class `Round`, shared with the
  full-screen button, which comes after it: Mike swapped them), lit blue, ring and all, while any of its options is on (`.selected`). Every button there, the round ones included,
  is one height (line-height 1.2; the outlines are inset shadows, not borders). On computers (sidebar showing)
  `playerAlign.js` lines the two bars up (Mike's design): the metronome icon ends where the time's digits (0:00)
  end, the last round button (full screen) stays where the row puts it, and the pill and the gear sit evenly between
  them (three equal gaps, Mike's design; `evenOutClickRow`); BPM and SWING start 16px after the time's box.
- **The look, app-wide (Mike's design pass):** blue (`--ml-accent`) marks what is on everywhere: check marks in the
  menus, the Auto Speed Up sliders and summary, the permutation tick boxes (green is only for go: play and add
  measure). Icons are thin outline SVGs (stroke 1.3 to 1.6, `currentColor`) in outline circles where they are round
  buttons: the metronome, the gear, a measure's remove button (`CLOSE_ICON`, viewHtml.js), the count screen's close
  and the clear buttons in Groove Info; the embed player has the same metronome and gear (equal heights). The bottom
  row's icons are thin outlines too, except Toms, which keeps its three dots (Mike's choice). Row label menus read in
  sentence case without the row's name or a "cancel" (`NOTE_LABEL_MENUS`). The Stickings row's menu also fills a measure
  with Doubles (RRLL) or Paradiddles (RLRR LRLL), repeating from the measure's start (`STICKING_PATTERNS`, Mike's request;
  the menu says only "Doubles" and "Paradiddles": drummers know them). The help and About pages (`info.css`)
  use the app's near-black, cards, Montserrat and blue.
- **Corners** (Mike's pick: the same as his Dashboard on mikeslessons.com) come in two, on every screen: 18px for the cards
  (the sheet music, the note grid, Permutation Options, the help page's), menus and dialogs, 10px for the small boxes in them
  (sidebar tiles, the white page inside its card, grid rows, menu items, text boxes). Buttons are pills or circles; the g logo
  keeps its own.
- **The PNG downloads** (Mike's request, to lay over his videos): Download PNG (black) and Download PNG (white), each
  all in one colour on a see-through background, the author and comment too (`sheetMusicInOneColour` in
  abcNotation.js; the exercise number's digits stay the opposite of their circle). The white file's name ends in
  "(white)". The SVG keeps the page's colours. The menus say Download SVG / PNG, without "images".
- **The bottom action row** (`#bottomActionRow`, under the note grid) is evenly spaced: Toms, Stickings, Download,
  Print, Share, then a dimmer Clear (`.bottomActionDanger`), last, so it is hard to hit by accident. Toms and
  Stickings are lit while their rows show (class `rowShown`, set in `showHideToms` / `stickingsShowHide`). Hiding
  them leaves their notes out of the link (gone after a reload), as it always has: Mike's choice, kept as is. Mike's
  pre-release simplification (less is more) took the menu's copies away: Edit has Undo and Redo only, Display has
  Show legend and Reverse stickings, and the Grooves library has no "Empty 16th note groove" (Templates start blank);
  Help is one menu item opening the help page, which links to About; there is no Advanced Edit, no Share button
  (the share-button library with its Facebook SDK) in the Share box, and no practice counter (Total Play Time). **Clear**
  (Mike's design; it cleared everything at once before) opens a small menu over the button, `#clearContextMenu`, as Download does (both only as
  wide as their longest choice): Clear notes (`clearNotes`, on top as the safer one) or Clear notes & text
  (`clearNotesAndText`: the title, author, comment and exercise number too; Templates keeps the author). With no text
  there is nothing to ask, so it clears at once (`gsBottomRow.clear` in main.js). Undo brings back either.
- **Measures that don't fit side by side wrap** one under another in the note grid (`#musicalInput` is
  `white-space: normal`; each `.staff-container` is nowrap). Every measure reserves the add-measure button's width
  (`modern.css`, `.staff-container:not(:has(#addMeasureButton))::after`), so wrapped measures line up note for note,
  and each has a 26px gap over it that `#measureContainer`'s negative top margin takes back over the first one. Over,
  not under: with blank room past the card's bottom edge, `#musicalInput` scrolled inside itself when a new measure was
  brought into view, cutting off the "?" (Mike's report) and, on phones, the top row.
- **Mobile mode** (where the sidebar hides: 900px wide or 500px tall and below; `modern.css`, "Mobile mode")
  makes the notation and the note grid fit a phone held sideways (an iPhone 16 is 852x393): the sheet music's
  blank top / bottom margins are trimmed (negative % margins on the first / last `#svgTarget svg`, never more than
  17px / 11px: a wide, short window's blank is no taller, and the accents were cut), hidden tom
  rows and labels are `display: none` (elsewhere they keep their room, `visibility: hidden`), so Hi-Hat, Snare
  and Kick sit together with the five-row layout's slim bars and a 3-row column highlight, and the gaps
  between sections are tighter. Across, a 1/16-note measure and its add-measure button fit from ~830px wide
  (no sideways scrolling): an 80px label column, notes 3px closer (`.bg-highlight` 32px to match), 12px gaps
  between beats, and smaller remove / add measure buttons; the rows and the add button sit in the middle of the
  grey card (13px above and below, equal sides). Smaller phones held sideways (850px wide or less, 500px tall or
  less) scale `#measureContainer` with CSS `zoom` in steps (0.95 ... 0.6, sized for a measure with its remove button;
  set by trying every width, since the measure is relatively wider at the smaller steps) so
  the measure and the whole add-measure button still fit, centred. Tablets and small windows with the sidebar
  showing (901px to 1112px wide) scale it the same way (0.9, 0.8, 0.75), so the add-measure button and the "?" stay
  on screen.
  Tablets held upright (600px to 900px wide, taller than 500px) get the same zoom steps as phones held sideways
  (the same media queries, each with an upright clause), so a 1/16 measure and its add-measure button fit; upright
  phones still scroll sideways. No "?" anywhere the sidebar hides. Popup menus taller than the screen sit at its top
  and scroll (`showContextMenu`), and a change of width (a phone turned) closes open menus and the beat chooser.
  The full-screen count's controls never squash (`flex: none`) and shrink in steps under 600px and 380px wide; the
  spaces from the click switch to the number, the number to the dots, and the dots to the slider are one size
  (`--count-gap`; Mike's rule: equidistant on every layout), and the number is as tall as that leaves room for, but on computers and tablets never over 58% of the screen's height (Mike's pick), with everything around it sized in `--u` to keep a 2560x1440 monitor's balance of controls to number, his favourite
  (container units, `.countNumber`). Desktop Chrome's own exit X, which shows only while the pointer is at the very
  top edge, can cover the switch: Mike chose the bigger number over the room once kept for it. On touch screens the player's
  BPM and Swing boxes are 16px (an iPhone zooms into smaller text boxes). In an embedded editor a dialog fits the
  part of the frame on screen and scrolls inside it (`embedFrame.js`).
  Phones held sideways (500px tall or less) also get tighter gaps
  between the player bar, the sheet music card and the grid (so one measure's notation and whole grid fit one
  screen, iPhone SE included), and slimmer
  bars: a 48px top bar and a 44px player bar with BPM and Swing on one row (content from 92px, not 116px).
  `ui.spec.js` ("phones", "phones held sideways") checks it.
- **The icon** (browser tab, bookmarks): the white g with its green dot on black, in a green frame with rounded
  corners (Mike's pick, after trying a green tile and a white one): `images/gscribe-icon.svg`, drawn from
  `GScribe_Logo_lone_g.svg`, and the PNGs made from it (`gscribe-icon-96.png`, `-192.png`), linked with `?v=2` so
  browsers fetch them again. `apple-touch-icon.png` (the phone's home screen) is unchanged: the phone rounds it itself.
- **Link previews** (`index.html` head): Open Graph / Twitter tags point at `images/GrooveScribe_share.png`
  (1200x630) by its absolute live URL, `https://montulli.github.io/GrooveScribe/images/GrooveScribe_share.png`,
  since link scrapers need an absolute address and don't run JavaScript. Update it if the site moves.
- **The Book page** (numbered exercises on printable pages, Ctrl+Alt+B) was taken out before release, on Dec 26, 2026
  (Mike's choice; the last commit with it is `14601b3`). Don't build book features here. Old book links (`?Book=`,
  `?BookAll=`) open the plain editor, and a book kept in a browser's `localStorage` (`gsBook`, `gsBookPage`) is neither
  read nor cleared. The exercise number, the comment box and spell check are Groove Info's own and stayed.
- **Trimmed before release** (nothing on screen changed; the site 5.0 MB to 3.6 MB): MIDI.js's Flash fallback
  (`MIDI.js/inc/SoundManager2`, no browser can use it) and its `Base64.js` polyfill (every browser has `btoa`), Font
  Awesome's sources and old font formats (its `font-awesome.min.css` and the woff2 / woff files stay; the css still
  names the others, which browsers never fetch), the unused Lato web font, the broken `GrooveJSSwapTest.html`, the
  old repeat button's code, the IE and old-Safari checks, a dead Google Drive fallback, debug leftovers, and unused
  colour variables and empty rules.
- Vendored globals (don't redefine): `Midi`, `MIDI`, `Abc`, `Pablo`. (The Share box's Share button, the share-button
  library with its Facebook / Reddit / Email list, was removed before release, Mike's choice: Copy covers sharing.)

## Refactor status (strangler-fig, ES-module migration)

Steps 1–3 complete: native ESM (no build); pure core extracted; `grooveData` contract
formalized. **Step 4 (decomposing GrooveWriter) is paused** with the high-value cuts done —
`permutations.js`, `viewHtml.js`, and the full `gridState.js` read layer are extracted, taking
`groove_writer.js` from ~5,800 → ~3,870 lines (~4,200 now, after later features). The remainder is mostly irreducible
controller/event-handler/DOM-write glue. If resumed, candidate cuts: the UI→grooveData
**bridge** (`grooveDataFromClickableUI` / `createMidiUrlFromClickableUI` — top-of-graph, needs a
ctx-bag) or the note **setters** (`set_*_state`, the DOM-**write** counterpart to `gridState`).
