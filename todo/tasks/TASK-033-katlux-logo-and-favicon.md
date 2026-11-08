# [TASK-033] Katlux Brand Identity: Custom Logo, Favicon, and Multi-Preset Theme Integration

- **Status**: `[x] CLOSED`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/presets`, `@katlux/showcase`
- **Assignee**: Unassigned

---

## Description

Design and implement a distinctive brand logo and complete favicon suite for the Katlux ecosystem, and integrate it universally across the documentation showcase, application templates, preset layouts, and metadata heads.

Katlux currently lacks a dedicated SVG logo icon and brand mark in the showcase navigation header (`AppHeader.vue`), landing page hero (`pages/index.vue`), mobile drawer, and browser tab headers. This task covers creating a modern, high-tech visual identity (symbolizing layered UI presetting, streaming data providers, and high-performance engineering), exporting optimized SVG and multi-resolution favicon assets, and implementing them across all presets and showcase views.

---

## Acceptance Criteria

- [x] **Brand Identity & Iconography Design**:
  - Design a vector logo mark (SVG) that embodies the Katlux identity:
    - Geometric/modern motif representing layered architectures (presetting + providers + components).
    - Adaptable to both dark and light theme contexts using CSS custom properties (`currentColor`, `--color-primary`, `--color-text`).
    - Compact standalone icon variant (for favicon, mobile headers, and small badge displays).
    - Full horizontal lockup variant (`[Logo Icon] Katlux`).
- [x] **Favicon & Web App Manifest Suite**:
  - Generate full asset suite in `apps/showcase/public/`:
    - `favicon.ico` (multi-size: 16x16, 32x32, 48x48)
    - `favicon.svg` (vector modern browser icon)
    - `apple-touch-icon.png` (180x180)
    - `favicon-32x32.png` & `favicon-16x16.png`
    - `site.webmanifest` with theme colors and Katlux application metadata.
  - Configure `app.head` in `apps/showcase/nuxt.config.ts`:
    - Link tags for `icon`, `apple-touch-icon`, and `manifest`.
    - Meta tags for `theme-color` aligned with Katlux design tokens.
- [x] **Global Application & Header Integration**:
  - **Showcase Header (`apps/showcase/components/AppHeader.vue`)**:
    - Add the Katlux logo mark and brand title as the primary home navigation link in `header-left`.
    - Support responsive scaling (icon-only on mobile screens, full lockup on tablet/desktop).
    - Ensure smooth hover micro-animations and accessibility (`aria-label="Katlux Home"`).
  - **Showcase Landing Page (`apps/showcase/pages/index.vue`)**:
    - Incorporate the brand mark into the hero banner and AI-assisted engineering header badge.
  - **Mobile Drawer & Sidebar**:
    - Display logo in mobile drawer header when navigation drawer is open.
- [x] **Preset & Reusable Component Support**:
  - Register `katlux-logo` icon in `@katlux/toolkit` / `@katlux/preset-modern` icon catalogs so developers can render it anywhere via `KIcon(iconname="katlux")` or `KIcon(iconname="katlux-logo")`.
  - Update MCP icon manifests to reflect the new SVG icon.
- [x] **Accessibility & Performance**:
  - Clean inline SVG paths with proper `viewBox`, `role="img"`, and accessible titles.
  - Zero layout shift (CLS) during hydration.

---

## Technical Notes

- Use SVG with CSS variables to ensure automatic adaptation when the active preset changes (e.g. Modern, Dark, or custom user presets).
- Avoid bitmap artifacts; ensure crisp rendering at 16px (favicon) up to high-DPI displays.

---

## Verification

- Command: `npx vitest run packages/katlux-mcp/tests/tools.spec.ts`
- Showcase routes to check:
  - `/` (Hero header & brand mark)
  - All routes (Browser favicon in tab, `AppHeader.vue` brand logo link)
  - Mobile viewport (Mobile drawer logo rendering)
