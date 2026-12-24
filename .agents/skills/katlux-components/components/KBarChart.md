### `KBarChart`
- **Purpose**: Versatile bar chart supporting simple, clustered, stacked, vertical, and horizontal orientations.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| Record<string, unknown>[]` | `undefined` | Data source |
| `fetchAll` | `boolean` | `true` | Automatically fetches full unpaginated dataset from server providers via `fetchAll()`; set to `false` to opt out and use paginated data only |
| `categoryField` | `string` | `'category'` | Key for categorical axis labels |
| `valueField` | `string` | `'value'` | Key for numeric bar lengths |
| `groupField` | `string` | `undefined` | Key for clustering or stacking subgroups |
| `orientation` | `'vertical' \| 'horizontal'` | `'vertical'` | Bar orientation direction |
| `mode` | `'simple' \| 'clustered' \| 'stacked'` | `'simple'` | Grouping display mode |
| `animated` | `boolean` | `true` | Bar height growth animation |
| `zoomable` | `boolean` | `true` | Interactive zoom support |
| `wheelNavigation` | `boolean` | `true` | Wheel zoom/pan support |
| `maxZoom` | `number` | `8` | Max zoom factor |
| `colors` | `string[]` | `undefined` | Color palette array |
| `backgroundColor` | `string` | `undefined` | Canvas background |
| `showLegend` | `boolean` | `true` | Displays legend |
| `xAxisTitle` | `string` | `undefined` | Label on X axis |
| `yAxisTitle` | `string` | `undefined` | Label on Y axis |

- **Events**:
| Event | Payload | Description |
| --- | --- | --- |
| `@click-point` | `(item: TChartRecord, index: number)` | Triggered when a bar is clicked |
| `@hover-point` | `(item: TChartRecord, index: number)` | Triggered when hovering over a bar |
| `@zoom-change` | `(scale: number)` | Emitted on chart zoom |
| `@pan-change` | `(offset: { x: number; y: number })` | Emitted on chart pan |
| `@error` | `(error: string \| null)` | Emitted when data fetching fails or clears on reload |

- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#tooltip` | `{ item: TChartRecord, index: number }` | Custom tooltip content for hovered bars |
| `#error` | `{ error: string, reload: () => Promise<void> }` | Custom error fallback rendered when data loading fails |

> **Server Provider Full-Dataset & Opt-Out**: By default (`:fetchAll="true"`), server-side DataProviders automatically fetch the unpaginated dataset via `provider.fetchAll()` without mutating active table pagination. Pass `:fetchAll="false"` to opt out and render only paginated data (useful when sharing a paginated server provider with `KDatatable`). Failures surface via the built-in retryable error alert, `@error` emit, and `#error` slot.

- **Example Usage (Pug + DataProvider)**:
```vue
<template lang="pug">
KBarChart(
  :dataProvider="salesProvider"
  categoryField="quarter"
  valueField="total"
  groupField="channel"
  orientation="vertical"
  mode="clustered"
  :zoomable="true"
  xAxisTitle="Quarter"
  yAxisTitle="Sales ($)"
)
</template>

<script setup lang="ts">
const salesProvider = new CFlatClientDataProvider({ pageSize: -1 })
salesProvider.setData([
  { quarter: 'Q1', total: 42000, channel: 'Online' },
  { quarter: 'Q2', total: 51000, channel: 'Online' },
  { quarter: 'Q1', total: 28000, channel: 'Retail' },
  { quarter: 'Q2', total: 33000, channel: 'Retail' }
])
</script>
```
