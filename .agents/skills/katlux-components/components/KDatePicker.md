### `KDatePicker` / `KHourPicker` / `KDateTimePicker`
- **Common Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `label` | `string` | `''` | There will be a label. |
| `v-model` | `string \| Date \| number \| [Date, Date] \| null` | `undefined` | Primary value binding |
| `v-model:day` | `string \| Date \| number \| null` | `undefined` | Alias for `v-model` (Date/Time) |
| `v-model:isOpen` | `boolean` | `false` | Controls dropdown visibility |
| `format` | `string` | *Varies* | Display and mask format |
| `showClear` | `boolean` | `false` | Show clear icon in the textbox |
| `placeholder` | `string` | `''` | Placeholder text |
| `disabled` | `boolean` | `false` | Disable interactions |
| `markedDays`| `IMarkedDay[]` | `[]` | Event dots on calendar |
| `definedDays`| `IDefinedDay[]`| `[]` | Styling for specific days |
| `validation` | `'success' \| 'warning' \| 'error' \| null` | `null` | Semantic validation state |
| `validationText`| `string` | `''` | message to display below input |

- **Component Specific Props**:
| Component | Prop | Type | Default | Description |
| --- | --- | --- | --- | --- |
| `KDatePicker` | `range` | `boolean` | `false` | Enable date range selection mode emitting [startDate, endDate] |
| `KDatePicker` | `valueMode` | `'date' \| 'date-only'` | `'date'` | Bind `Date` objects (`'date'`) or timezone-safe `'YYYY-MM-DD'` strings (`'date-only'`) |
| `KDatePicker` | `viewCount` | `number` | `1` | Number of calendar months displayed |
| `KDatePicker` | `min` | `Date \| string \| null` | `null` | Minimum selectable date (inclusive); earlier dates are disabled and rejected |
| `KDatePicker` | `max` | `Date \| string \| null` | `null` | Maximum selectable date (inclusive); later dates are disabled and rejected |
| `KDatePicker` | `v-model:day` | `string \| Date \| number \| [Date, Date] \| null` | `undefined` | Alias for `v-model` |
| `KHourPicker` | `step` | `number` | `30` | Minute selection interval |
| `KHourPicker` | `startHour` | `string` | `'00:00'` | Earliest selectable time |
| `KHourPicker` | `endHour` | `string` | `undefined` | Latest selectable time |
| `KDateTimePicker` | `timeFormat` | `string` | `'HH:mm'` | Internal time list format |
| `KDateTimePicker` | `timeStep` | `number` | `30` | Minute selection interval |
