### `KPieChart`
- **Purpose**: Pie and donut chart with animated arcs, slice highlights, percentages, and legend.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| Record<string, unknown>[]` | `undefined` | Data source |
| `labelField` | `string` | `'label'` | Slice category label key |
| `valueField` | `string` | `'value'` | Numeric slice magnitude key |
| `donut` | `boolean` | `false` | When true, renders with an inner cutout ring |
| `animated` | `boolean` | `true` | Arc expansion animation |
| `colors` | `string[]` | `undefined` | Slice color palette |
| `backgroundColor` | `string` | `undefined` | Canvas background |
| `showLegend` | `boolean` | `true` | Displays legend |
| `title` | `string` | `undefined` | Chart title |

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
