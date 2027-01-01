# Azhurel 2D — separate polish review branch

This branch leaves the release soundtrack, original painted boss/world/portrait sprites, save schema, levels, purchases configuration and main deployment intact. All changes are for a review build; no native signing, release or Pages deployment.

- Refined title panel and brief communications sequence, preserving original Vera portraits and story text. Reveal and Continue actions are clearly labeled, and a separate "Skip story · Launch ship" action clears transient player input before entering Breakout.
- Text speed now controls the real typewriter including Instant, and reduced effects is a saved switch that also follows system reduced-motion preference for the primary scene effects.
- Early scout/dart/cruiser and Rosefall shapes gain extra facets; bullets have a dark keyline and brighter hostile cores; ship hit feedback is concentrated along the edge; tripwires show emitters and their actual active span. The HUD gains subtle backing without moving the editable layout.
- Vera fires a visible teal two-shot burst every 1.4 seconds, matching the old long-run budget of one shot every 0.7 seconds. The shot type/cadence change applies only during actual Cinder combat. The interception option is deferred until real play establishes balance. All other allies are unchanged.
- The boss cue continues through its defeat presentation and level banner. The opening remains quiet while the separately requested prologue music is pending; story simulation stays frozen. No alternate boss recording yet. Existing user-provided tracks are untouched.
- Non-invasive contextual Breakout guidance uses actual moves/shots and pickups without training injections; a visible warning flags failed local storage writes.
- Support/privacy wording matches the no-checkout release and optional feedback email field.

Automated checks: typecheck, 590 passing tests (including updated Cinder shot scope/cadence, reduced camera shake, text settings and boss audio presentation); Expo web export successful. The cloud command environment has no functioning local Chromium binary, and the official Playwright installer was unavailable. Initial draft CI passed real Chromium credits, soundtrack playback, 13 screen text checks, multi-touch and 105 controller/keyboard checks. The polish-specific script is being verified after removing an assumption about a DOM attribute. Physical phone listening, player balance, and signed native testing remain unverified. Do not merge until Michael has tried the review candidate.
