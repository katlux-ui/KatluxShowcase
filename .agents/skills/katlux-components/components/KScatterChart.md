### `KScatterChart`
- **Purpose**: Scatter and bubble chart plotting multi-dimensional coordinates with variable bubble sizes.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| Record<string, unknown>[]` | `undefined` | Data source |
| `xField` | `string` | `'x'` | Horizontal coordinate key |
| `yField` | `string` | `'y'` | Vertical coordinate key |
| `seriesField` | `string` | `undefined` | Series group key |
| `sizeField` | `string` | `undefined` | Optional bubble diameter scale key |
| `labelField` | `string` | `undefined` | Point tooltip label key |
| `animated` | `boolean` | `true` | Point entrance animation |
| `zoomable` | `boolean` | `true` | Interactive zoom support |
| `wheelNavigation` | `boolean` | `true` | Wheel zoom/pan support |
| `maxZoom` | `number` | `10` | Max zoom factor |
| `colors` | `string[]` | `undefined` | Series color palette |
| `backgroundColor` | `string` | `undefined` | Canvas background |
| `showLegend` | `boolean` | `true` | Displays legend |
| `xAxisTitle` | `string` | `undefined` | Label on X axis |
| `yAxisTitle` | `string` | `undefined` | Label on Y axis |

> **Server Provider Chart Single-Page Architecture**: By design, server-side data providers draw one page to support future charting features (pagination, zooming/virtual navigation). To fetch the entire dataset or plot aggregated series across all records, configure `pageSize: -1` on the provider or use a client-side provider (`CFlatClientDataProvider`).

- **Example Usage (Pug + DataProvider)**:
```vue
<template lang="pug">
KScatterChart(
  :dataProvider="metricsProvider"
  xField="latencyMs"
  yField="throughput"
  seriesField="tier"
  sizeField="requests"
  labelField="service"
  :zoomable="true"
  xAxisTitle="Latency (ms)"
  yAxisTitle="Throughput (req/s)"
)
</template>

<script setup lang="ts">
const metricsProvider = new CFlatClientDataProvider({ pageSize: -1 })
metricsProvider.setData([
  { latencyMs: 18, throughput: 1200, tier: 'Edge', requests: 8500, service: 'auth-edge' },
  { latencyMs: 42, throughput: 840, tier: 'Core', requests: 5200, service: 'orders-api' }
])
</script>
```

