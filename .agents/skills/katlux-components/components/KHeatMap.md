### `KHeatMap`
- **Purpose**: Two-dimensional matrix heat grid visualizing values with continuous color gradients.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| Record<string, unknown>[]` | `undefined` | Data source |
| `fetchAll` | `boolean` | `true` | Automatically fetches full unpaginated dataset from server providers via `fetchAll()`; set to `false` to opt out and use paginated data only |
| `rowField` | `string` | `'row'` | Vertical matrix row key |
| `columnField` | `string` | `'column'` | Horizontal matrix column key |
| `valueField` | `string` | `'value'` | Numeric matrix cell value key |
| `colorLow` | `string` | `undefined` | Minimum intensity gradient color |
| `colorHigh` | `string` | `undefined` | Maximum intensity gradient color |
| `colors` | `string[]` | `undefined` | Custom multi-stop gradient array |
| `backgroundColor` | `string` | `undefined` | Canvas background |
| `showLegend` | `boolean` | `true` | Gradient legend bar |
| `xAxisTitle` | `string` | `undefined` | Label on horizontal axis |
| `yAxisTitle` | `string` | `undefined` | Label on vertical axis |

- **Events**:
| Event | Payload | Description |
| --- | --- | --- |
| `@click-point` | `(item: TChartRecord, index: number)` | Triggered when a heatmap cell is clicked |
| `@hover-point` | `(item: TChartRecord, index: number)` | Triggered when hovering over a heatmap cell |
| `@error` | `(error: string \| null)` | Emitted when data fetching fails or clears on reload |

- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#tooltip` | `{ item: TChartRecord, index: number }` | Custom tooltip content for hovered cells |
| `#error` | `{ error: string, reload: () => Promise<void> }` | Custom error fallback rendered when data loading fails |

> **Server Provider Full-Dataset & Opt-Out**: By default (`:fetchAll="true"`), server-side DataProviders automatically fetch the unpaginated dataset via `provider.fetchAll()` without mutating active table pagination. Pass `:fetchAll="false"` to opt out and render only paginated data (useful when sharing a paginated server provider with `KDatatable`). Failures surface via the built-in retryable error alert, `@error` emit, and `#error` slot.

- **Example Usage (Pug + DataProvider)**:
```vue
<template lang="pug">
KHeatMap(
  :dataProvider="activityProvider"
  rowField="day"
  columnField="hour"
  valueField="commits"
  :showLegend="true"
  xAxisTitle="Hour of Day"
  yAxisTitle="Day of Week"
)
</template>

<script setup lang="ts">
const activityProvider = new CFlatClientDataProvider({ pageSize: -1 })
activityProvider.setData([
  { day: 'Mon', hour: '09:00', commits: 14 },
  { day: 'Mon', hour: '14:00', commits: 27 },
  { day: 'Tue', hour: '09:00', commits: 19 },
  { day: 'Tue', hour: '14:00', commits: 31 }
])
</script>
```

---

## 2.9. Directives Reference
