### `KCheckbox` / `KRadiobox`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `v-model` | `boolean \| string \| number \| unknown[]` | `null` | Binding state |
| `label` | `string` | `''` | Label text |
| `value` | `string \| number \| boolean \| Record<string, unknown>` | `undefined` | Value when selected |
| `disabled` | `boolean` | `false` | Disable input |
| `validation` | `'success' \| 'warning' \| 'error' \| null` | `null` | Semantic validation state |
| `validationText`| `string` | `''` | message to display below input |
- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `label` | None | Custom content for the checkbox label (overrides the `label` prop) |
| `default` | None | Fallback for the label area |
