### `KLineChart`
- **Purpose**: Interactive multi-series line chart with optional smooth curves, markers, tooltips, and wheel navigation.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| Record<string, unknown>[]` | `undefined` | Data provider or raw array of data points |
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

> **Server Provider Chart Single-Page Architecture**: By design, server-side data providers draw one page to support future charting features (pagination, zooming/virtual navigation). To fetch the entire dataset or plot aggregated series across all records, configure `pageSize: -1` on the provider or use a client-side provider (`CFlatClientDataProvider`).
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

