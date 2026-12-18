### `KLineChart`
- **Purpose**: Interactive multi-series line chart with optional smooth curves, markers, tooltips, and wheel navigation.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| Record<string, unknown>[]` | `undefined` | Data provider or raw array of data points |
| `fetchAll` | `boolean` | `true` | Automatically fetches full unpaginated dataset from server providers via `fetchAll()`; set to `false` to opt out and use paginated data only |
| `xField` | `string` | `'x'` | Key for horizontal X-axis values |
| `yField` | `string` | `'y'` | Key for vertical Y-axis values |
| `seriesField` | `string` | `undefined` | Key for multi-series grouping |
| `animated` | `boolean` | `true` | Enables path entrance animations |
| `zoomable` | `boolean` | `true` | Enables drag-box and interactive zooming |
| `wheelNavigation` | `boolean` | `true` | Enables scroll-wheel zooming and panning |
| `maxZoom` | `number` | `10` | Maximum zoom magnification factor |
| `colors` | `string[]` | `undefined` | Array of theme color hex/CSS codes |
| `backgroundColor` | `string` | `undefined` | Chart canvas background |
| `showLegend` | `boolean` | `true` | Displays color-coded legend |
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
>
> **Streaming & Progressive Batch Rendering**: When bound to a batching provider (`CAPIFlatClientDataProvider` or `CFlatClientDataProvider` with `batchSize`), `useChartData` snapshots dataset updates so the chart's `shallowRef` updates reactively on every arriving chunk. For live streaming charts, consider `:animated="false"` to avoid restarting entrance animations on each chunk.

- **Example Usage (Pug + DataProvider)**:
```vue
<template lang="pug">
KLineChart(
  :dataProvider="revenueProvider"
  xField="month"
  yField="revenue"
  seriesField="region"
  :animated="true"
  :zoomable="true"
  xAxisTitle="Month"
  yAxisTitle="Revenue ($)"
)
</template>

<script setup lang="ts">
const revenueProvider = new CFlatClientDataProvider({ pageSize: -1 })
revenueProvider.setData([
  { month: 'Jan', revenue: 12400, region: 'EMEA' },
  { month: 'Feb', revenue: 15800, region: 'EMEA' },
  { month: 'Jan', revenue: 18200, region: 'NA' },
  { month: 'Feb', revenue: 21500, region: 'NA' }
])
</script>
```

