# SurveyOS Enterprise Design System

## Direction

Use Corporate Enterprise as the common shell, Advanced BI for analytical workspaces, and Geospatial Intelligence only for spatial modules. These are modes within one product, not separate themes.

## Tokens

```css
--color-navy-900: #102d48;
--color-blue-700: #245779;
--color-teal-600: #009c9c;
--color-bg: #f4f6f9;
--color-surface: #ffffff;
--color-border: #dce4ed;
--color-text: #182b40;
--color-text-secondary: #64748b;
--color-warning: #b7791f;
--color-success: #15803d;
--color-error: #b91c1c;
```

Evaluate these against actual logo assets and WCAG AA contrast before P1. Avoid decorative gradients, dark analytical cards, and excessive shadows.

## Typography

- Inter/system sans-serif.
- Display 32/40, page title 24/32, section 18/26, component 15/22, body 14/21, caption 12/18.
- Font weights: 400 body, 600 controls, 700 headings.
- Tabular numerals for counts, percentages, time, and monetary values.
- Letter spacing zero except optional uppercase metadata labels.

## Layout

- Header: 56–64 px.
- Sidebar: 232 px expanded, 64 px collapsed.
- 12-column responsive content grid.
- Spacing scale: 4, 8, 12, 16, 24, 32, 48.
- Radius: 6 px controls, 8 px cards/dialogs.
- Shadow: one restrained elevation token for overlays only.

## Core components

- App shell, breadcrumb/project context, page header, command bar.
- Primary/secondary/danger/icon buttons with tooltips.
- Text, select, multi-select, date range, checkbox, radio, toggle.
- Status badge, KPI tile, analytical card, empty/error/loading states.
- Data table with density, sticky header, column menu, pagination.
- Filter bar with active chips, sample size, reset.
- Tabs only for sibling views; no duplicated sidebar/tab navigation.
- Chart frame with title, denominator, legend, inspect/export menu.

## Accessibility

- WCAG AA contrast; visible keyboard focus; semantic headings.
- 44 px touch targets on field/mobile surfaces; minimum 36 px admin controls.
- Do not encode status with colour alone.
- Tables require captions/labels and keyboard-operable actions.
- Respect reduced motion and browser zoom to 200%.

## Governance

Implement tokens and primitives in dedicated files during P1. Do not continue appending page-specific global overrides to the end of `styles.css`.

