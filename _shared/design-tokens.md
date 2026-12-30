# Visual Design Tokens

Distilled from the attached `DESIGN.md` (`public/assets/aistudio/shadcn.com-DESIGN_c3237f77.md`).

- **Typography**: `Geist` throughout (display 48px/1.1, weight 600, tracking -0.05em; lead 18px/28px; item heading 16px/24px medium; action 14px/20px medium; body small 14px/20px; small label 12px/16px medium). Numbers in tables/metrics use `tabular-nums`. `JetBrains Mono` reserved strictly for expression inputs and JSON previews.
- **Colors**: `#ffffff` canvas, `#f5f5f5` stage wash, `#000000` ink & primary actions, `#171717` control ink, `#737373` muted text, `#e5e5e5` hairline edge, `#d4d4d4` dot backdrop, `#fafafa` inverse text.
- **Chromatic discipline**: Marketing/chrome stays monochrome. Chart series use subtle sky/blue translucent fills inside preview frames. Semantic status (violations, warnings, errors) always pairs color with explicit text label and icon.
- **Radii**: hero actions `26px`, announcement `9999px`, quilt panels `24px`, search/tab tracks `10px`, preview frames `14px`, utility controls `8px`, selected tab chip `6px`.
- **Elevation**: single soft panel shadow (`0px 0px 0px 1px rgba(23,23,23,0.05), 0px 1px 3px rgba(0,0,0,0.1), 0px 1px 2px -1px rgba(0,0,0,0.1)`).
- **Landing composition**: 64px sticky header (no sign-in/sign-up), compact opening promise, 4-column interface quilt backed by live engine outputs, 256px closing white veil, interactive template preview frame, 96px single-sentence attribution footer.
