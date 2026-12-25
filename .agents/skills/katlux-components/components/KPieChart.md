### `KPieChart`
- **Purpose**: Pie and donut chart with animated arcs, slice highlights, percentages, and legend.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| Record<string, unknown>[]` | `undefined` | Data source |
| `fetchAll` | `boolean` | `true` | Automatically fetches full unpaginated dataset from server providers via `fetchAll()`; set to `false` to opt out and use paginated data only |
| `labelField` | `string` | `'label'` | Slice category label key |
| `valueField` | `string` | `'value'` | Numeric slice magnitude key |
| `donut` | `boolean` | `false` | When true, renders with an inner cutout ring |
| `animated` | `boolean` | `true` | Arc expansion animation |
| `colors` | `string[]` | `undefined` | Slice color palette |
| `backgroundColor` | `string` | `undefined` | Canvas background |
| `showLegend` | `boolean` | `true` | Displays legend |
| `title` | `string` | `undefined` | Chart title |

- **Events**:
| Event | Payload | Description |
| --- | --- | --- |
| `@click-point` | `(item: TChartRecord, index: number)` | Triggered when a slice is clicked |
| `@hover-point` | `(item: TChartRecord, index: number)` | Triggered when hovering over a slice |
| `@error` | `(error: string \| null)` | Emitted when data fetching fails or clears on reload |

- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#tooltip` | `{ item: TChartRecord, index: number }` | Custom tooltip content for hovered slices |
| `#error` | `{ error: string, reload: () => Promise<void> }` | Custom error fallback rendered when data loading fails |

> **Server Provider Full-Dataset & Opt-Out**: By default (`:fetchAll="true"`), server-side DataProviders automatically fetch the unpaginated dataset via `provider.fetchAll()` without mutating active table pagination. Pass `:fetchAll="false"` to opt out and render only paginated data (useful when sharing a paginated server provider with `KDatatable`). Failures surface via the built-in retryable error alert, `@error` emit, and `#error` slot.

- **Example Usage (Pug + DataProvider)**:
```vue
<template lang="pug">
KPieChart(
  :dataProvider="shareProvider"
  labelField="segment"
  valueField="amount"
  :donut="true"
  :showLegend="true"
  title="Revenue Share"
)
</template>

<script setup lang="ts">
const shareProvider = new CFlatClientDataProvider({ pageSize: -1 })
shareProvider.setData([
  { segment: 'Enterprise', amount: 54000 },
  { segment: 'Mid-Market', amount: 31000 },
  { segment: 'Self-Serve', amount: 15000 }
])
</script>
```
