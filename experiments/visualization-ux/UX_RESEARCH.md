# Natural Tuner — UX integration research (Agent 4)

**Status:** isolated, interactive UX prototype; no production UI integration proposed in this experiment.

**Coordination:** [Issue #253](https://github.com/juv4uk/natural-tuner/issues/253)  
**Radial-history core inspected:** [PR #256](https://github.com/juv4uk/natural-tuner/pull/256)  
**Main snapshot inspected:** `4f678eb5ecf0cef438218e338446db6293e70a25`  
**Files reserved by this experiment:** `experiments/visualization-ux/` only.

## 1. Scope and boundaries

The issue already has separate workstreams for (1) pitch-history geometry, (2) circular waveform, and (3) alternative musical measurements. This report takes the fourth workstream: how a player moves between these modes, understands their meaning, and adjusts only the controls that matter to the selected view.

The inspected PR #256 contains the isolated `RadialPitchHistory` core and tests; it does not change the shared UI files. Its design keeps a five-second, bounded in-memory buffer, uses `frequencyToDialAngle`, places newer samples outside, and breaks paths on long gaps or octave changes. This prototype treats that core as the future source for Mode A; it does not copy or replace its implementation.

Active PRs #114, #135, #145, #203, #89, #85, #73, #72, and #61 currently claim one or more of `index.html`, `src/main.ts`, and `src/styles.css`. PR #256 does not claim those files. This experiment therefore stays under its own directory and leaves all three shared files, DSP, YIN/MPM/AC, and the microphone pipeline untouched.

## 2. Navigation model

### Five primary modes, not one composite chart

The prototype exposes five top-level modes:

1. **Історія висоти** — “Is the note steady over time?”
2. **Осцилограма** — “What does the actual waveform look like?”
3. **Утримання** — “How much valid time was inside the target tolerance?”
4. **Вібрато** — “How deep and how fast is the periodic pitch movement?”
5. **Гармоніки** — “What relative partials shape the timbre?”

A mode answers one question. Switching modes retains the same selected synthetic test signal, which makes comparisons fair and helps reveal when the same sound creates different visual evidence.

### Submodes stay one level lower

The three pitch-history renderings (line, points, ribbon) belong inside the pitch-history mode. The three waveform coordinate systems (polar, phase-locked, phase portrait) belong inside the waveform mode. They are not five/six more top-level tabs: promoting every rendering style to a primary mode would mix “what is measured?” with “how is it drawn?”

This creates two levels of choice:

- **Primary mode:** changes the musical question/data semantics.
- **Submode:** changes only the rendering of the same data.

### Shared and contextual controls

The shared control is the test-signal selector (in a production version, the source status would also be shared). It stays visible in every mode. Settings are contextual:

| Mode | Useful controls | Why they are contextual |
|---|---|---|
| Pitch history | time window, radial depth, trace style | these change temporal context and visual density |
| Waveform | sample window, amplitude scale, coordinate system | waveform time/phase and vertical/radial gain are not pitch-history settings |
| Hold ring | cents tolerance | changes the definition of “held in tune” |
| Vibrato | analysis window | trades response speed for stable rate/depth estimation |
| Harmonic ring | number of partials, normalization | changes spectral detail without changing the F₀ readout |

The advanced controls sit in a collapsible settings region. On narrow screens it starts collapsed; the plot, signal choice, and mode description remain above it.

## 3. Mathematical contracts presented by the UX

### Mode A — radial history of pitch

For a captured frequency `fᵢ` at time `tᵢ`:

- `θᵢ = frequencyToDialAngle(fᵢ, dialOriginHz)` — same octave-circle geometry as the tuner;
- `ageRatio = clamp((now − tᵢ) / T, 0, 1)`;
- `rᵢ = rOuter − ageRatio × (rOuter − rInner)`.

The newest sample sits on the outside and the oldest sample moves inward. A stable frequency has stable `θ`, so the path is a radial spoke. Vibrato oscillates around a nearby angle; a glide turns around the circle. A path must break across missing data and octave changes. A changed color/line style must not alter the underlying frequency samples.

The prototype uses the same C4-at-twelve-o’clock octave-angle convention for its mock-up and labels only the C4 origin; it does not add a competing note grid.

### Mode B — three coordinate systems for sampled waveform

These modes use a synthetic time-domain audio signal in the prototype, not the pitch-history points.

1. **Polar waveform:** `φᵢ = 2π·i/N` (sample time around the circle); `rᵢ = r₀ + k·sᵢ` (radius follows signed sample amplitude). The number of loops in the window changes with frequency; amplitude scale changes radial excursion.
2. **Phase-locked circular waveform:** resample one fundamental period so phase moves from `0` to `2π`; `r(φ) = r₀ + k·s(φ)`. A pure sine keeps the same simple shape as F₀ changes; harmonic content deforms the contour. F₀ therefore remains a separate numerical readout.
3. **Circular phase portrait / Lissajous:** `xᵢ = sᵢ`, `yᵢ = sᵢ₊ₖ`, where `k` approximates a quarter of the fundamental period. A pure sine gives a near-circle; added harmonics deform it. The lag and signal quality must be labelled because this is not a time-history plot.

A critical UX distinction: the phase-locked waveform may look almost unchanged between different frequencies, while the number beside it changes. This is expected because the phase is normalized to one period. The harmonic-rich scenario keeps F₀ at 440 Hz but changes the waveform contour and harmonic ring.

### Mode C — three separate summaries

- **Hold ring:** `100 × (valid frames with |cents| ≤ tolerance) / (all valid frames)`. The UI must show the cents tolerance and valid/invalid sample context; otherwise “100%” can disguise that very little valid audio was available.
- **Vibrato compass:** angular position represents time across the selected window; radial excursion represents cents. Rate is estimated from repeated crossings of the demeaned cents contour, and depth is expressed in cents. A slow monotonic drift is labelled “trend”, not vibrato. A real integration should use robust peak/zero-crossing confidence and preserve an “insufficient evidence” state.
- **Harmonic ring:** angle identifies the harmonic number and radius identifies a normalized partial amplitude. F₀ is printed separately. The strongest spectral line must not silently become “the pitch”; a timbre change is not automatically a pitch change.

## 4. Eleven required test scenarios

| Scenario | Pitch history | Waveform / phase portrait | Hold / vibrato / harmonics |
|---|---|---|---|
| Stable sine 440 Hz | straight radial line | stable periodic shape | 100% in tolerance; no vibrato; fundamental only |
| Stable +5 cents | parallel, slightly offset angle | same shape, shifted F₀ readout | depends on chosen tolerance; no vibrato |
| Slow drift | gradual rotation | locally changing period | hold percentage falls; vibrato mode says trend |
| Slow/deep vibrato (4.5 Hz, ±12¢) | clearly wavy trace | repeated cycle modulation | larger depth and lower rate |
| Fast/shallow vibrato (8 Hz, ±4¢) | finer, faster angular ripple | denser cycle modulation | smaller depth and higher rate |
| Glide | continuous angular turn | cycle length changes during transition | hold falls; distinguish trend from periodic vibrato |
| Octave jump | same octave-normalized angle, but path breaks | F₀/cycle count changes | octave transition must be announced, not hidden |
| Short attack | brief new trace near outer radius, then silence | short envelope | only valid attack frames count; no stale spectrum |
| Pause / lost signal | no line bridges the gap | explicit “pause / no samples” | invalid time is excluded and reported |
| Harmonic-rich tone (F₀ 440 Hz) | same angle as pure 440 | contour deforms | harmonic ring grows; F₀ stays 440 Hz |
| Noisy / unstable F₀ | visibly jittery, with gaps if estimates fail | noisy contour | flag low confidence; avoid asserting a precise vibrato rate |

The prototype selector includes all eleven. The “pause” case deliberately contains an internal gap and a recent loss so the history can show a break while the instantaneous waveform/spectrum can explicitly show no current samples.

## 5. Responsive layout and accessibility

- Desktop: visualization and numerical readout occupy the main column; mode explanation, legend, and contextual settings occupy a right rail.
- Mobile: one column; mode selector becomes a horizontally scrollable tab strip; plot retains a square aspect ratio; advanced settings collapse below the plot; the page itself does not overflow horizontally.
- The top-level selector uses a tablist with arrow-key navigation and Home/End; the associated panel is ready synchronously, which supports automatic tab activation. See the WAI-ARIA Tabs Pattern: https://www.w3.org/WAI/ARIA/apg/patterns/tabs/.
- Primary and submode controls are 42–58 CSS pixels high, above WCAG 2.2’s 24×24 CSS-pixel minimum pointer target (where spacing/exceptions apply): https://www.w3.org/TR/WCAG22/#target-size-minimum.
- The base text and muted text palettes were checked against the panel token: `#eef4f7` on `#18242e` ≈ 14.22:1; `#a9b8c2` on `#18242e` ≈ 7.76:1; `#7dd3c7` on `#18242e` ≈ 9.03:1. These exceed the 4.5:1 normal-text WCAG AA threshold for those exact color pairs; this is a token-level calculation, not a full conformance audit of every state or chart stroke. WCAG source: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.
- Information is not encoded by hue alone: labels, shape/style, numeric units, explicit gap legend, and a monochrome palette are included. WCAG 2.2 explains that color should not be the only visual means of conveying information: https://www.w3.org/TR/WCAG22/#use-of-color.
- The demo has no continuous animation and includes both a manual reduced-motion control and `prefers-reduced-motion` handling. MDN explains that the media feature reflects the user’s OS preference to minimize non-essential movement: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion.

## 6. Performance and mobile considerations

The demo only redraws after a mode, scenario, submode, or setting change; it has no animation loop and does not retain microphone PCM. It creates at most 240 history points, 720 waveform points, 240 vibrato points, and eight partial markers per render. All arrays are ephemeral synthetic data.

For production integration:

- Keep the history buffer bounded (the inspected PR #256 core already specifies five seconds and a maximum of 256 accepted samples).
- Keep waveform PCM to a short ring buffer sized to the current waveform window; do not store it in measurement history or localStorage.
- Render only the active visualization. Do not run waveform, spectrum, history and vibrato calculations at full cadence when their views are inactive.
- On mobile, sample/paint at a controlled cadence (roughly display-friendly 20–30 updates/s for history; not one DOM update per audio sample). The audio buffer and the SVG/canvas drawing rate should remain separate.
- Scale waveform display by relative amplitude or user-adjustable gain; do not interpret microphone gain changes as a pitch change.
- Treat no-signal and low-confidence states as first-class UI states rather than zero-frequency values.

No real-phone microphone or battery benchmark was performed in this UX-only prototype. The browser layout and interaction test below is not a substitute for hardware performance measurement.

## 7. Browser validation

Headless Chromium + Playwright: **24 checks passed**.

Validated:

- all five top-level modes and six submode renderings;
- the stable 440 Hz radial path keeps one angular coordinate;
- octave transition and pause create separate history path segments;
- waveform methods render and show F₀ separately;
- waveform pause and spectrum pause show explicit no-signal states;
- stable hold returns 100% with the configured ±10 cents tolerance;
- slow/deep and fast/shallow vibrato produce different rate estimates (approximately 4.60 Hz and 7.90 Hz in this discrete test); slow drift is labelled “trend”;
- harmonic spectrum displays partial markers while F₀ stays independent;
- every one of the eleven synthetic signals can be switched through all five modes without JavaScript runtime errors;
- arrow-key navigation activates the next tab;
- no page-level horizontal overflow at 320, 360, 390, 430, 700, 768, 1024 or 1440 CSS pixels.

The 4.60/7.90 Hz numbers are UX-prototype estimates from a discrete 300-point synthetic cent trace, not a claim about the production vibrato detector. The production algorithm should be independently specified and tested by Agent 3.

## 8. Recommendation for the integrated UX

Keep **five selectable primary modes** with one active plot at a time. Preserve **line / points / ribbon** inside history and **polar / phase-locked / portrait** inside waveform as submodes. Keep the test scenario/source status common, and keep tolerance, time span, amplitude scale and harmonic count specific to their own mode. Make the pitch-history mode the initial view because it is the new dial-centered feature; make the other modes equally reachable without placing them all on the same screen.

This is an interaction-architecture recommendation, **not a vote for one waveform algorithm or one pitch-trace style**. The modes and submodes should remain independently selectable until the four agents’ evidence is compared in Issue #253.
