### `KBarChart`
- **Purpose**: Versatile bar chart supporting simple, clustered, stacked, vertical, and horizontal orientations.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| Record<string, unknown>[]` | `undefined` | Data source |
| `categoryField` | `string` | `'category'` | Key for categorical axis labels |
| `valueField` | `string` | `'value'` | Key for numeric bar lengths |
| `groupField` | `string` | `undefined` | Key for clustering or stacking subgroups |
| `orientation` | `'vertical' \| 'horizontal'` | `'vertical'` | Bar orientation direction |
| `mode` | `'simple' \| 'clustered' \| 'stacked'` | `'simple'` | Grouping display mode |
| `animated` | `boolean` | `true` | Bar height growth animation |
| `zoomable` | `boolean` | `true` | Interactive zoom support |
| `wheelNavigation` | `boolean` | `true` | Wheel zoom/pan support |
| `maxZoom` | `number` | `10` | Max zoom factor |
| `colors` | `string[]` | `undefined` | Color palette array |
| `backgroundColor` | `string` | `undefined` | Canvas background |
| `showLegend` | `boolean` | `true` | Displays legend |
| `xAxisTitle` | `string` | `undefined` | Label on X axis |
| `yAxisTitle` | `string` | `undefined` | Label on Y axis |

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
