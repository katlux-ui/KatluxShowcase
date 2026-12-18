### `KScatterChart`
- **Purpose**: Scatter and bubble chart plotting multi-dimensional coordinates with variable bubble sizes.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| Record<string, unknown>[]` | `undefined` | Data source |
| `fetchAll` | `boolean` | `true` | Automatically fetches full unpaginated dataset from server providers via `fetchAll()`; set to `false` to opt out and use paginated data only |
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

> **Server Provider Full-Dataset & Opt-Out**: By default (`:fetchAll="true"`), server-side DataProviders automatically fetch the unpaginated dataset via `provider.fetchAll()` without mutating active table pagination. Pass `:fetchAll="false"` to opt out and render only paginated data. Failures surface via the built-in retryable error alert, `@error` emit, and `#error` slot.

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

