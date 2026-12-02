# CPN/STA exact percentile overlays

Date: 2026-12-03
Base: `main` at `0ce4268d9764877ea849916bf3fa8e3dfe5169ba`

## Intent

Show constant-pitch-note (CPN) intervals and stationary turning points (STA) on the existing Ornament Lab cents/time graph without inventing a symmetric confidence band. The same contour-analysis result must feed the chart and phrase summary.

## Goals

- Preserve the actual P05 and P95 offsets from the note median independently.
- Keep `pitchSpreadCents = P95 - P05` for existing numeric summaries.
- Project each real percentile boundary independently onto the existing chart axes.
- Draw CPN bands beneath the measured trace and STA markers above it.
- Reuse one `analyzePitchContourComponents` result per recording analysis.

## Non-goals

- No automatic gamaka/meend/raga classification.
- No second contour graph or second pitch-capture path.
- No change to audio capture, DTW comparison, phase segmentation, or bore calculations.

## Approaches considered

1. A second graph: rejected because it duplicates axes and makes time/pitch comparison harder.
2. A symmetric `median ± spread/2` band: rejected because it is mathematically wrong for skewed distributions.
3. One SVG with independent P05/P95 band edges and STA markers: selected because it preserves measured geometry and the current UI.

## Design decisions

- Add `pitchP05OffsetCents` and `pitchP95OffsetCents` to `ConstantPitchNoteComponent`.
- Calculate both from the same cents samples after subtracting the component median; derive spread as their difference.
- Extend `buildTraceChart` with typed CPN/STA annotations and return chart-space bands/markers.
- Render SVG layers in order: grid, CPN bands, measured phase trace, STA markers.
- Compute CPN/STA once in `renderOrnamentAnalysis` and pass the object to both renderers.

## Verification

- Regression test with a deliberately skewed slow contour verifies P05/P95 asymmetry.
- Geometry test verifies the real lower/upper offsets, not a symmetric approximation.
- UI contract test verifies a single chart and shared analysis result.
- GitHub Actions `npm test`, `npm run build`, `npm run build:pages`, `npm run ui:smoke`, and screenshot acceptance are the merge gate.
