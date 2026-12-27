# Design System Brief

## Approved visual direction
- Style: bright, playful cartoon.
- Mascot: cute cabinet-character shown as a small interface companion outside cabinet cards.
- Palette: orange primary, yellow highlights, sky-blue accents, warm-white surfaces.
- Themes: light and dark mode.
- Navigation: desktop sidebar; mobile bottom navigation.

## Typography

- Bricolage Grotesque sets the Cubby wordmark and major headings. Use the shared title tracking and enough line height for names that wrap. [Bricolage Grotesque typeface](https://github.com/ateliertriay/bricolage)
- DM Sans sets body copy, navigation, form controls, and dense labels. Vite serves both variable fonts from the app as WOFF2 assets. [Fontsource Bricolage Grotesque package](https://fontsource.org/fonts/bricolage-grotesque/use)

## Initial screen map
1. Dashboard: greeting, Add Anything action, cabinet cards, recent saves, compact analytics.
2. Cabinet view: personalized cabinet header, shelves, entry cards, search/filter controls.
3. Add Anything: photo/screenshot, link, movie/series, note, physical item.
4. Entry detail: preview, description, tags, type-specific information, edit/move/delete.
5. Analytics: totals and simple breakdowns by type/category.
6. Settings: profile, theme, and account controls.

## UI behavior
- Mascot provides brief contextual help, empty-state encouragement, and upload/AI status cues.
- Keep mascot small and away from primary actions. Its floating label appears on hover and keyboard focus so it does not cover other controls.
- Use a chevron for links inside Cubby. Reserve outward arrows for links that open another site.
- While a list loads, show placeholders in the shape of its content and announce the status to screen readers.
- Do not rely on color alone to communicate status.
- Keep text contrast readable in both themes.
- Use reduced-motion-friendly animation and visible focus states.

## Proposed tokens to refine
Orange for primary actions; yellow for highlights; sky blue for secondary/information; warm white for light surfaces; deep navy/charcoal for text and dark surfaces.

## Foundation mascot

The [transparent cabinet artwork](../web/src/assets/cubby-cabinet.webp) was generated with the built-in ImageGen tool. The Dashboard serves a resized WebP with the transparent background preserved.

### ImageGen prompt

> Use case: illustration-story. Create a single transparent PNG cutout for the Cubby personal organizer dashboard. Subject: a small, friendly anthropomorphic two-drawer cabinet, honey-orange painted wood body, curved corners, top drawer with two tiny expressive espresso eyes and an understated smile, bottom drawer with one curved pull painted muted sky blue, a simple demure stance with short rounded legs. Charming modern storybook character with refined editorial gouache texture, crisp rounded silhouettes, subtle ink-like contours, warm amber, natural cream, and one sky-blue accent. Show the whole character in three-quarter front view, centered, fills about 83% of the square. Keep geometry simple and readable at 170 pixels. True transparent alpha around every side and between feet. Only the one cabinet character. No background, no lettering, no logo, no ground plane, no separate decorations.
