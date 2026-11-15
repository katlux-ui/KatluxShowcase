### `KLoader`
- **Props**:
| Prop | Type | Default | Accepted Values | Description |
| --- | --- | --- | --- | --- |
| `loading` | `boolean` | `false` | `true`, `false` | Toggle visibility |
| `overlay` | `boolean` | `false` | `true`, `false` | Cover parent container |
| `size` | `string` | `'medium'` | `'small'`, `'medium'`, `'large'` | Spinner dimensions |
| `label` | `string` | `undefined` | Any string | Optional status text rendered below the spinner |
- **Slots**:
  - `default`: Optional custom content rendered below the spinner (overrides `label` prop)
