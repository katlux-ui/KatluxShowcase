### `KHeatMap`
- **Purpose**: Two-dimensional matrix heat grid visualizing values with continuous color gradients.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider \| Record<string, unknown>[]` | `undefined` | Data source |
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
