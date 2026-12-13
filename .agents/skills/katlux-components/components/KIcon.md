### `KIcon`
- **Purpose**: Inline SVG icon renderer supporting built-in preset icons, custom registered icons (`registerSvgIcon`), and raw inline `<svg>` markup with automatic SSR-safe XSS sanitization.
- **Props**:
| Prop | Type | Default | Accepted Values | Description |
| --- | --- | --- | --- | --- |
| `iconname` | `string` | `''` | Icon name, raw `<svg>` string, or registered icon key | Built-in SVG name (without `.svg`), inline `<svg>` string, or custom registered icon |
| `name` | `string` | `undefined` | Icon name, raw `<svg>` string, or registered icon key | Optional alias for `iconname` |
| `width` | `number \| string` | `undefined` | Number (`px`) or CSS length/variable | Width of the rendered icon |
| `height` | `number \| string` | `12` | Number (`px`) or CSS length/variable | Height of the rendered icon |
| `rotate` | `number \| string` | `0` | Degrees | Clockwise rotation angle in degrees |
- **Available Icons**: `'close'`, `'search'`, `'chevron'`, `'calendar'`, `'folder'`, `'file'`, `'home'`, `'arrow-left'`, `'arrow-right'`, `'arrow-up'`, `'arrow-down'`, `'plus'`, `'minus'`, `'multiply'`, `'divide'`, `'info'`, `'mail'`, `'type'`, `'hash'`, `'user'`, `'check'`, `'settings'`, `'trash'`, `'edit'`, `'menu'`, `'more-vertical'`, `'warning'`, `'eye'`, `'eye-off'`, `'logout'`, `'refresh'`, `'download'`, `'upload'`, `'link'`, `'bell'`, `'phone'`, `'message-square'`, `'star'`, `'heart'`, `'shopping-bag'`, `'share'`, `'lock'`, `'map-pin'`, `'copy'`, `'external-link'`, `'clock'`, `'camera'`, `'image'`, `'katlux'`, `'katlux-logo'`.
- **Styling**: Icons inherit their primary color from `currentColor` (set via CSS `color`). For complex icons with secondary layers (e.g. `calendar`), define the `--icon-secondary` CSS variable (e.g., `--icon-secondary: var(--primary-900);`).
- **Security & Sanitization**: Inline and registered SVG strings are automatically sanitized via `sanitizeHtml()` (`runtime/utils/sanitize.ts`), an SSR-safe, zero-DOM strict SVG/HTML allowlist tokenizer and reconstructor. It runs identically across Browser, Node SSR, and Edge workers, stripping event handlers (including unspaced `onload=...` and slash-delimited attributes), nested tag reconstructions (`<scr<script>ipt>`), `<script>`, `<style>`, `<foreignObject>`, external/`javascript:` `<use href>` references, and entity-encoded URIs while preserving safe presentation/geometry attributes and local `#fragment` IDs.
- **Testing Note**: `KIcon` resolves built-in SVG assets at runtime via Vite's `import.meta.glob`. In headless Vitest environments, `import.meta.glob` may resolve empty without a running dev server; unit tests (`KIcon.logic.spec.ts` and `KIcon.unit.test.ts`) validate sizing, registration, sanitization, and SSR/client parity. Full built-in SVG rendering is verified in browser E2E tests.

```pug
KIcon(iconname="check" :width="24" :height="24" :rotate="0")
```
