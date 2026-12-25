### `KAreaChart`
- **Purpose**: Area chart component displaying volume/trends beneath lines with support for stacked and unstacked modes.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| Record<string, unknown>[]` | `undefined` | Data provider or raw data array |
| `fetchAll` | `boolean` | `true` | Automatically fetches full unpaginated dataset from server providers via `fetchAll()`; set to `false` to opt out and use paginated data only |
| `xField` | `string` | `'x'` | Key for horizontal X-axis values |
| `yField` | `string` | `'y'` | Key for vertical Y-axis values |
| `seriesField` | `string` | `undefined` | Key for multi-series grouping |
| `stacked` | `boolean` | `false` | When true, stacks series areas cumulatively |
| `animated` | `boolean` | `true` | Enables path entrance animations |
| `zoomable` | `boolean` | `true` | Enables interactive zooming |
| `wheelNavigation` | `boolean` | `true` | Enables mouse-wheel zoom & pan |
| `maxZoom` | `number` | `10` | Maximum zoom magnification factor |
| `colors` | `string[]` | `undefined` | Color palette array |
| `backgroundColor` | `string` | `undefined` | Canvas background |
| `showLegend` | `boolean` | `true` | Displays legend |
| `xAxisTitle` | `string` | `undefined` | Label displayed on X axis |
| `yAxisTitle` | `string` | `undefined` | Label displayed on Y axis |

- **Events**:
| Event | Payload | Description |
| --- | --- | --- |
| `@click-point` | `(item: TChartRecord, index: number)` | Triggered when a data point is clicked |
| `@hover-point` | `(item: TChartRecord, index: number)` | Triggered when hovering over a data point |
| `@zoom-change` | `(scale: number)` | Emitted on chart zoom |
| `@pan-change` | `(offset: { x: number; y: number })` | Emitted on chart pan |
| `@error` | `(error: string \| null)` | Emitted when data fetching fails or clears on reload |

- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#tooltip` | `{ item: TChartRecord, index: number }` | Custom tooltip content for hovered points |
| `#error` | `{ error: string, reload: () => Promise<void> }` | Custom error fallback rendered when data loading fails |

> **Server Provider Full-Dataset & Opt-Out**: By default (`:fetchAll="true"`), server-side DataProviders automatically fetch the unpaginated dataset via `provider.fetchAll()` without mutating active table pagination. Pass `:fetchAll="false"` to opt out and render only paginated data (useful when sharing a paginated server provider with `KDatatable`). Failures surface via the built-in retryable error alert, `@error` emit, and `#error` slot.

- **Example Usage (Pug + DataProvider)**:
```vue
<template lang="pug">
KAreaChart(
  :dataProvider="trafficProvider"
  xField="day"
  yField="sessions"
  seriesField="source"
  :stacked="true"
  :zoomable="true"
  xAxisTitle="Date"
  yAxisTitle="Sessions"
)
</template>

<script setup lang="ts">
const trafficProvider = new CFlatClientDataProvider({ pageSize: -1 })
trafficProvider.setData([
  { day: 'Mon', sessions: 420, source: 'Organic' },
  { day: 'Tue', sessions: 560, source: 'Organic' },
  { day: 'Mon', sessions: 210, source: 'Direct' },
  { day: 'Tue', sessions: 290, source: 'Direct' }
])
</script>
```
