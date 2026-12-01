# Mealwise UI and Brand Guidelines

## Component workflow

- Use **shadcn-svelte** for interface components. Before using a component that is not already in the project, add it with the CLI from the repository root: `pnpm dlx shadcn-svelte@latest add <component>`.
- Import installed components from the configured UI alias `#lib/components/ui/<component>` (for example, `import { Button } from '#lib/components/ui/button';`). Follow the component's current shadcn-svelte API and Svelte conventions.
- Do not recreate a shadcn-svelte component with a raw HTML control when the corresponding component is suitable. Native elements remain appropriate for semantic structure and for cases with no suitable library component.
- Customize component appearance through the shared theme tokens in `src/routes/layout.css` and component variants/classes. Keep shadcn-svelte accessibility, keyboard behavior, and semantics intact while applying the brand styling.
- Avoid one-off hard-coded colors in components. Prefer the shared semantic tokens (`bg-primary`, `text-foreground`, `border-border`, and related utilities) so light and dark themes remain consistent.

## Mealwise brand

Mealwise is a modern recipe discovery and ingredient price comparison app. Its visual identity is minimal, friendly, practical, and youthful, with a clean Gen Z feel. Keep layouts calm and legible; use playful details sparingly. Avoid rustic cookbook styling, heavy decoration, gradients, and excessive food-themed icons.

### Typography

- Use **DynaPuff** for primary page headings (`h1`) and prominent hero titles.
- Use **Chewy** for secondary headings (`h2`–`h6`) and short section labels.
- Use **Sour Gummy** for paragraphs and general interface/body text.
- The Google Fonts stylesheet is loaded in `src/app.html`. Shared Tailwind font tokens are defined in `src/routes/layout.css`: `font-heading`, `font-subheading`, and `font-sans` (Sour Gummy).
- Keep DynaPuff and Chewy to headings; use Sour Gummy for longer text so recipe details, prices, and controls remain easy to scan. Retain a sans-serif or cursive fallback in font stacks.

### Core colors

- Herb green: `#315C45` — primary brand color for key actions, links, selected states, and identity marks.
- Warm cream: `#FAF7F0` — light theme page background and light logo/favicons background.
- Charcoal: `#252923` — primary text and dark surfaces.
- Tomato coral: `#D8755B` — restrained highlight color for small accents and editorial emphasis; do not use as the default action color.
- Soft sage: `#E4EBDD` — gentle secondary surfaces, chips, and selected backgrounds.

Use high-contrast foregrounds. Keep green as the main action color, cream as the light canvas, charcoal for readable text, and sage/coral as supporting colors. Price and availability states must remain clear without relying on color alone.

### Theme tokens

- Map the shadcn-svelte semantic CSS variables in `src/routes/layout.css` to the Mealwise palette for both `:root` and `.dark` themes.
- In light mode, use warm cream for the page background, white or cream-tinted cards, charcoal foregrounds, herb green primary actions, sage secondary/accent surfaces, and softened but readable borders and muted text.
- In dark mode, use charcoal or a slightly lifted charcoal for the page background and cards, warm cream foregrounds, an accessible lightened herb-green primary or a dark-green primary with cream foreground, and restrained sage/coral accents. Ensure inputs, borders, focus rings, charts, and sidebar tokens also receive intentional dark values.
- Keep semantic meaning consistent across themes: primary means the main action, secondary means supportive action, muted means low emphasis, destructive means error/removal, and accent means a restrained highlight.

### Logo and icon assets

- App favicon: `/favicon.png`; light/dark variants: `/favicon-light.png` and `/favicon-dark.png`.
- Wordmark mark files: `/logo.png`, `/logo-light.png`, and `/logo-dark.png`.
- Preserve the transparent backgrounds of logo variants. The favicon variants intentionally use solid backgrounds.
- Do not distort, recolor ad hoc, add effects to, or recreate these marks inline. Keep adequate clear space and use the matching light/dark asset on its intended surface.

## Mealwise mascot reference

- The canonical character model and turnaround reference is `static/mealwise-mascot-reference.png`. Use it as the visual reference whenever generating, drawing, or animating the mascot; the sheet shows front, left, back, and right views.
- The canonical design is a cute Maldives-inspired whale shark girl with a round fish-like head, blue-gray skin and white spots, small side fins, a coral floral headband, cream top, herb-green apron, short legs, and cream/herb-green shoes.
- The current canonical design has **no tail**. Do not reintroduce a whale tail in new mascot art or animation.
- Keep the face, head shape, spot pattern, outfit, accessories, shoes, colors, and proportions consistent across every pose and view. Store all animation sheets in `static/spritesheets/`. Use the 12-frame transparent sheets listed in `static/spritesheets/README.md`; each loop should begin and end on the canonical idle pose and use smooth intermediate frames.
- Use the reusable component `src/lib/components/Mascot.svelte` wherever the app displays an animated mascot. Pass an animation name such as `animation="checkingPrices"`, `animation="shoppingList"`, `animation="exploreMeals"`, or `animation="exploreDrinks"`; do not implement separate sprite timers or background-position logic in pages.
- Treat earlier mascot images and sprite sheets as historical drafts. Use `static/mealwise-mascot-reference.png` as the source of truth when updating or regenerating them.
