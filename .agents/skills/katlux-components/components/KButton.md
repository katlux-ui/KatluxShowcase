### `KButton`
- **Props**:
| Prop | Type | Default | Accepted Values |
| --- | --- | --- | --- |
| `type` | `string` | `'default'` | `'default'`, `'primary'`, `'danger'`, `'success'`, `'warning'`, `'info'`, `'light'`, `'dark'` |
| `size` | `string` | `'medium'` | `'small'`, `'medium'`, `'large'` |
| `disabled` | `boolean` | `false` | Disables interaction |
| `loading` | `boolean` | `false` | Shows spinner and disables |
| `iconOnly` | `boolean` | `false` | Renders square 1:1 aspect-ratio icon button |
| `href` | `string` | `undefined` | Renders via `KBaseLink` (`NuxtLink` / `RouterLink` for internal routes, native `<a>` for external URLs or router-less Vue apps) |
- **Events**: `@click`
- **Slots**: `default` (Button label/content), `icon` (Optional custom icon slot, positioned inside the button or as icon-only content)
