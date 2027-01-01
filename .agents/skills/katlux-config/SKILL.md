---
name: katlux-config
description: Katlux Toolkit project configuration, development standards, and installable packages reference. Use this skill when setting up standalone Vue 3 + Vite (vite.config.ts, main.ts with createKatlux), Nuxt 3 (nuxt.config.ts, app.config.ts), reviewing Nuxt-vs-Vue differences, or installing packages.
---

# Katlux Toolkit: Project Configuration & Development Standards

## Development Standards (Toolkit, Presets, Blocks)

1. **Mandatory Testing**: Every component (whether in `@katlux/toolkit`, presets, or blocks) requires unit and edge-case test coverage to guarantee full functionality and prevent regressions.
2. **Accessibility & WAI-ARIA**: All components implement appropriate WAI-ARIA roles (`role="dialog"`, `role="tablist"`, `role="grid"`, etc.), focus traps, keyboard navigation (`Enter`, `Space`, `Escape`), and accessible input clips (never `display: none` on interactive inputs).
3. **Translation-First Labels & Clean Props**: User-facing UI text, `aria-label`s, placeholders, empty state messages, button labels, and JS/TS strings use internationalization translation functions (`t('...')` / `:aria-label="t('...')"`). Avoid hardcoded English strings, static fallbacks (`|| ''`), or bloating props with extra label fields.
4. **CSS Variables Usage & Preset Selectors**: Styling properties (colors, fonts, sizes, borders, border-radii, shadows, gaps, margins, paddings, transitions) use CSS variables (e.g. `var(--primary-500)`, `var(--border-radius-md)`, `var(--component-gap)`). Preset root selectors use space-separated attribute selectors (`[data-preset~="preset-name"]`) rather than substring matching (`*=`). Avoid `!important` on preset theme rules to enable dynamic preset switching.
5. **No Deep Relative Imports**: Avoid deep relative imports (e.g. `../../../../composables/...`). Always use workspace or framework module aliases (such as `#toolkit/composables/...`, `#toolkit/components/...`, etc.) for clean, maintainable import paths.

## Template & Indentation Standards

1. **Template**: Always use **Pug** (`lang="pug"`).
2. **Indentation**: Use **Tabs**.
3. **Pug Tip**: Use `v-pre` on code blocks: `pre(v-pre) code {{ content }}`.
4. **Binding**: Bind DataProviders: `KDatatable(:dataProvider="myProvider")`.

---

## Standalone Vue 3 + Vite Installation & Configuration

Katlux runs as a first-class library in **standalone Vue 3 + Vite (CSR)** apps with Nuxt-parity `.vue` DX (zero-import `K*` components, composables, `@katlux/providers` classes/enums, generated TypeScript declarations, SCSS mixins, and local `presets/` auto-discovery).

### 1. Install Packages

```bash
npm install @katlux/toolkit@alpha @katlux/providers@alpha
# Optional presets, blocks & AI MCP helper
npm install @katlux/preset-modern@alpha @katlux/preset-dark@alpha @katlux/block-charts@alpha @katlux/block-ecommerce@alpha
npm install -D @katlux/mcp-helper@alpha
# Optional: if your own SFCs use <template lang="pug"> or SCSS
npm install -D pug sass
```

### 2. Configure `vite.config.ts`

```typescript
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import katlux from '@katlux/toolkit/vite'
import modern from '@katlux/preset-modern/vite'
import dark from '@katlux/preset-dark/vite'
import charts from '@katlux/block-charts/vite'
import ecommerce from '@katlux/block-ecommerce/vite'

export default defineConfig({
	plugins: [
		vue(),
		katlux({
			presets: [modern(), dark()],
			blocks: [charts(), ecommerce()],
			// Optional overrides (defaults shown):
			// presetsDir: 'presets',               // auto-discovers presets/ or src/presets/
			// srcDir: 'src',
			// dts: 'src/katlux-auto-imports.d.ts', // set false to disable
			// globalComponents: false,             // set true for dynamic <component :is="'KButton'">
			// autoImport: true,                    // auto-import K* components, composables & providers
			// injectBaseCss: true,                 // imports default preset CSS automatically
			// injectMixins: true,                  // injects Katlux SCSS mixins into SFC styles
			// autoAiReference: false,              // opt-in .agents/skills/ sync on vite dev
		}),
	],
})
```

### 3. Configure `src/main.ts` (`createKatlux`)

`createKatlux()` accepts the exact same `katluxToolkit` and `katluxProviders` shape as Nuxt's `app.config.ts`. Register `vue-router` and `vue-i18n` **before** `createKatlux()` so `KBaseLink` resolves `<RouterLink>` and `useKatluxI18n()` auto-detects `$t`/`$i18n`:

```typescript
import { createApp } from 'vue'
import { createKatlux } from '@katlux/toolkit/vue'
import modern from '@katlux/preset-modern/vue'
import dark from '@katlux/preset-dark/vue'
import App from './App.vue'

const app = createApp(App)

app.use(createKatlux({
	presets: [modern(), dark()],
	katluxToolkit: {
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Modern', value: 'modern' },
			{ name: 'Dark Mode', value: 'dark' },
			{ name: 'Dark over Modern', value: ['dark', 'modern'] },
		],
		activePreset: ['dark', 'modern'],
	},
	katluxProviders: {
		locale: 'en-US',
	},
}))

app.mount('#app')
```

Ensure `tsconfig.json` includes `src/**/*.d.ts` (or `src/katlux-auto-imports.d.ts`) so generated global types are picked up by `vue-tsc`.

---

## Nuxt 3 (SSR + Nitro) vs. Standalone Vue 3 (CSR) Differences

Day-to-day `.vue` authoring, components, presets, blocks, client DataProviders, client caches, and 24 built-in locales work identically in both targets:

| Concern | Standalone Vue 3 + Vite (CSR) | Nuxt 3 (SSR + Nitro) |
| :--- | :--- | :--- |
| **Config files** | `vite.config.ts` (`katlux()`) + `src/main.ts` (`createKatlux()`) | `nuxt.config.ts` + `app.config.ts` |
| **Preset switching** | `useKatluxPreset()` (`{ activePreset, presetList, setPreset }`) | `useKatluxPreset()` (also synced with `useAppConfig()` & SSR state) |
| **Link resolution (`KBaseLink` / `KButton`)** | `RouterLink` (with `vue-router`), custom `linkComponent`, or native `<a>` | `NuxtLink` (internal) or native `<a>` (external) |
| **i18n (`useKatluxI18n`)** | Auto-detects `vue-i18n` (`$t`/`$i18n`) registered before `createKatlux()`, or explicit `i18n` option; 24 built-in locales | Auto-installs `@nuxtjs/i18n` (declare before `@katlux/toolkit` for custom locales); 24 built-in locales |
| **AI skills auto-sync** | `katlux({ autoAiReference: true })` (default `false`) | `katluxToolkit: { autoAiReference: true }` (default `false`) |
| **Server-only features** | **Not available (CSR-only):** no Nitro server routes, `SSR: true` hydration (`fetchWithSSR`/`getSSRData`), `CServerSessionCache`, `CNodeCryptoEncryptionProvider` (use `CWebCryptoEncryptionProvider`), or server-written `HttpOnly` `CCookieCache` | Full SSR + Nitro support |

---

## `nuxt.config.ts`

```typescript
export default defineNuxtConfig({
	modules: ['@katlux/toolkit'],
	katluxToolkit: {
		// Module Options
		// autoAiReference: Opt-in automatic sync of AI skill references to .agents/skills/katlux-* during `nuxt dev`.
		// Default is false (zero repository side-effects). Set to true to automatically sync skills in dev mode,
		// or initialize once on-demand via `npx @katlux/toolkit@alpha katlux-ai-init --all`.
		autoAiReference: false, // Default is false (opt-in)
	},
	runtimeConfig: {
		public: {
			katluxToolkit: {
				template: 'default', // Active template name
				templatesDir: '~/templates', // Path to custom template overrides
			},
		},
	},
})
```

> [!NOTE]
> **AI Skills Auto-Sync (`autoAiReference`)**:
> By default, `autoAiReference` is `false` to ensure `nuxt dev` never creates unprompted files in consumer repositories. Set `katluxToolkit: { autoAiReference: true }` in `nuxt.config.ts` to automatically synchronize modular skill documentation to `.agents/skills/` during development with cryptographic hash protection (user-modified files are never overwritten). Alternatively, generate references and IDE configurations on demand via `npx @katlux/toolkit@alpha katlux-ai-init --all`.

> [!NOTE]
> `@katlux/toolkit` automatically installs `@nuxtjs/i18n` with a minimal English default if it is not already present in the consumer's `modules` array. Katlux components rely on `nuxtApp.$t` for all user-facing labels and ARIA strings. If you need custom locales or translation files, add `'@nuxtjs/i18n'` with your own configuration to `modules` **before** `'@katlux/toolkit'` and the toolkit will skip its default installation.

---

## `app.config.ts`

```typescript
export default defineAppConfig({
	katluxToolkit: {
		presetList: [
			{ name: 'Default', value: 'default' },
			{ name: 'Modern', value: 'modern' },
			{ name: 'Dark Mode', value: 'dark' },
			{ name: 'Dark over Modern', value: ['dark', 'modern'] } // Multi-preset inheritance stack
		],
		// Accepts a single preset string (e.g., 'modern') or a priority array (e.g., ['dark', 'modern'])
		// Priority order: Dark overrides Modern, which overrides Default fallback
		activePreset: ['dark', 'modern'],
	},
	katluxProviders: {
		// Project-level default locale for all ADataProvider instances (Tier 2 in locale resolution)
		// Precedence: instance option/runtime -> app.config.ts / global config -> $i18n.locale -> undefined
		locale: 'en-US',
	},
})
```

---

## Security & Content Security Policy (CSP) Standards

1. **Cookie Security & CSRF**:
   - Keep authentication credentials in a **server-set `HttpOnly` cookie**, never in `localStorage`/`sessionStorage`/client-written cookies (readable by any XSS).
   - For cookies written through `CCookieCache`, flags are constructor options: `sameSite` (default `'lax'`), `secure` (auto-detected from the request protocol), `httpOnly` (default `true`, server writes only), `path`. See the `katlux-providers` skill.
   - `SameSite=Lax`/`Strict` is the baseline CSRF defense. For stricter needs (token-based CSRF), use a Nuxt-level module such as `nuxt-security` rather than rolling your own in the app.

2. **Content Security Policy (CSP)**:
   - Configure CSP headers in `nuxt.config.ts` (via `routeRules` or server middleware) to prevent XSS and malicious inline scripts:
   ```typescript
   export default defineNuxtConfig({
     routeRules: {
       '/**': {
         headers: {
           'Content-Security-Policy': [
             "default-src 'self'",
             "script-src 'self'",
             "style-src 'self' 'unsafe-inline'",
             "img-src 'self' data: https:",
             "font-src 'self' https: data:",
             "connect-src 'self'",
             "frame-ancestors 'none'",
             "base-uri 'self'",
             "form-action 'self'"
           ].join('; ')
         }
       }
     }
   })
   ```

3. **SVG & Rich Text Sanitization**:
   - `KIcon` sanitizes all inline and registered SVG strings through `sanitizeHtml()` (`@katlux/toolkit`, `runtime/utils/sanitize.ts`), an SSR-safe, zero-DOM strict allowlist tokenizer and reconstructor.
   - Because it uses no `DOMParser` or `jsdom`, it produces identical sanitized output in Browser, Node SSR, and Edge runtimes, neutralizing attribute-without-space (`onload=...`), nested tag reconstruction (`<scr<script>ipt>`), `<foreignObject>`, external/`javascript:` `<use href>`, and entity-encoded URI vectors.
   - Only allowlisted SVG/HTML tags, safe presentation/geometry attributes, and strictly scoped local `#fragment` or `http(s):` URIs are emitted.

---

## Installable Katlux Packages

| Package Name | Current Version | Description | Installation Command |
| --- | --- | --- | --- |
| `@katlux/toolkit` | `0.1.1-alpha.153` | Core Vue 3 / Vite plugin (`./vite`, `./vue`) & Nuxt 3 module, UI components, composables, and default preset | `npm install @katlux/toolkit@alpha` |
| `@katlux/providers` | `0.1.1-alpha.140` | Core data providers, client caching, and state structures | `npm install @katlux/providers@alpha` |
| `@katlux/preset-modern` | `0.1.1-alpha.127` | Modern design preset and styling variables | `npm install @katlux/preset-modern@alpha` |
| `@katlux/preset-dark` | `0.1.1-alpha.58` | Sleek Dark Mode design preset | `npm install @katlux/preset-dark@alpha` |
| `@katlux/block-charts` | `0.1.1-alpha.127` | Pre-built charting block components | `npm install @katlux/block-charts@alpha` |
| `@katlux/block-ecommerce` | `0.1.1-alpha.127` | Pre-built eCommerce block components | `npm install @katlux/block-ecommerce@alpha` |
| `@katlux/mcp-core` | `0.1.0-alpha.32` | Katlux-agnostic MCP server host, plugin auto-discovery loader, `katlux_batch`, and workspace introspection | `npm install -D @katlux/mcp-core@alpha` |
| `@katlux/mcp-helper` | `0.1.0-alpha.32` | Katlux UI & DataProvider MCP plugin (automatically depends on `@katlux/mcp-core`) | `npm install -D @katlux/mcp-helper@alpha` |
| `@katlux/mcp-workflow` | `0.1.0-alpha.32` | Optional Katlux-agnostic AI `todo/` task & workflow plugin for `@katlux/mcp-core` | `npm install -D @katlux/mcp-workflow@alpha` |

> [!NOTE]
> Katlux packages are currently published under the `@alpha` tag on NPM. Always append `@alpha` or the specific version tag when adding dependencies.

---

## Monorepo Development Workflow

The project is a monorepo with apps under `apps/` and packages under `packages/`.

```bash
# Start the showcase dev server
cd apps/showcase && npm run dev
# OR from root (if workspace script is configured)
npm run dev
```

In dev mode, the showcase's `nuxt.config.ts` aliases `@katlux/*` package imports directly to their source `src/` directories (bypassing `dist/`). These aliases are **only active in development** (`process.env.NODE_ENV !== 'production'`) and should never appear in a consuming app's config.

```bash
# Build an individual package before publishing
cd packages/katlux-toolkit && npm run build
cd packages/katlux-providers && npm run build
```

```bash
# Publish packages to the beta npm tag
node publish.mjs
```

---

## Typecheck Scopes & Verification Commands

The repository enforces three distinct typecheck scopes to guarantee type safety across packages, tests, and the consuming showcase Nuxt application:

| Scope | Script | Command | Purpose |
| :--- | :--- | :--- | :--- |
| **Root (Packages & Tests)** | `npm run typecheck` | `vue-tsc --noEmit` | Validates all packages (`packages/**`) and integration tests (`tests/**`), excluding `apps/**`. |
| **Strict Providers Package** | `npm run typecheck:providers` | `tsc -p packages/katlux-providers/tsconfig.json --noEmit` | Strict mode check on `@katlux/providers` source and unit specs. |
| **MCP Packages Suite** | `npm run typecheck:mcp` | `tsc` across `katlux-mcp-core`, `katlux-mcp-helper`, `katlux-mcp-workflow` | Strict mode check on the 3-package MCP suite and specs. |
| **Showcase Application** | `npm run typecheck:showcase` | `npx nuxi prepare apps/showcase && vue-tsc --noEmit -p apps/showcase/tsconfig.json` | Validates the showcase Nuxt app including layouts, pages, and components using generated `.nuxt` types. |
| **Complete Monorepo Suite** | `npm run typecheck:all` | Runs all three scopes sequentially | Enforced in GitHub Actions CI (`.github/workflows/ci.yml`) on every push and PR. |

