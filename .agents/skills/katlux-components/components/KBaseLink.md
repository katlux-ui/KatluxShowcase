### `KBaseLink`
Cross-framework link wrapper powered by `resolveLinkComponent()`. Renders `NuxtLink` or `RouterLink` (bound via `:to`) for internal routes, an explicit `linkComponent` override supplied via `provideKatluxContext()`, or native `<a>` (bound via `:href`) for external URLs, `external: true`, or router-less Vue 3 apps.

- **Props**:
| Prop | Type | Default | Accepted Values |
| --- | --- | --- | --- |
| `to` | `string \| Record<string, unknown>` | `undefined` | Internal route path or Vue Router location object |
| `href` | `string` | `undefined` | Destination path or external URL |
| `target` | `string` | `undefined` | Link target attribute (e.g. `'_blank'`) |
| `rel` | `string` | `undefined` | Link relationship attribute (e.g. `'noopener'`) |
| `external` | `boolean` | `false` | Forces native `<a>` rendering even for relative paths |
- **Slots**: `default` (Link label/content)
