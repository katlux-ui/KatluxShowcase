# Changelog

All notable changes to the Katlux monorepo packages and showcase application will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.1.1-alpha] - 2026-08-19

### Added
- **KAlert Component**: Added full implementation supporting 4 visual types (`info`, `success`, `warning`, `danger`), optional `title` header, dismissible state with fade animation, and `@dismiss` event.
- **KCalendar Week View**: Implemented `KCalendarWeek` component supporting week-grid layout, current date highlighting, and day selection. Added multi-month view (`:viewCount="3"`) and week view examples to the documentation.
- **E-Commerce Blocks Navigation**: Added E-Commerce Overview route (`/blocks/ecommerce`) to sidebar navigation for easy accessibility.
- **White-Labeling & Data Provider Docs**: Added detailed explanations of HSL CSS design tokens, dynamic preset theme/template swapping, multi-tenant SaaS integration strategies, and the 6 built-in data caching strategies to the Showcase homepage (`index.vue`).

### Changed
- **Showcase Code Blocks**: Standardized all `<pre>` tags inside `CodeBlock` components with `v-pre` directives to prevent Vue template compiler slot parsing errors.
- **Mobile Responsiveness**: Improved responsive grid layouts, card widths, and code block overflow handling across all showcase pages.

### Removed
- **Unused Search Tree Components**: Removed stubbed `KSearchTree` and `KSearchTreeDropdown` components; search functionality will be integrated directly via DataProvider filter parameters in a future release.
