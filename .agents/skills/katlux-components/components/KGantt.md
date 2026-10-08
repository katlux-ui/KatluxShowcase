### `KGantt`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | **Required** | Resource data source |
| `columns` | `ITreeViewColumn[]`| **Required** | Left-side resource columns |
| `treeColumnIndex` | `number` | `0` | Column index displaying the hierarchical tree expander |
| `startDate` | `Date \| string` | Now - 15d | Timeline start date (date mode) |
| `endDate` | `Date \| string` | Now + 45d | Timeline end date (date mode) |
| `startingPoint` | `number` | `undefined` | Timeline starting integer (numeric mode) |
| `endingPoint` | `number` | `undefined` | Timeline ending integer (numeric mode) |
| `mode` | `string` | `'date'` | Timeline mode: `'date'` or `'numeric'` |
| `snapTo` | `string` | `'day'` | Drag snapping unit |
| `editable` | `boolean` | `true` | Enables interactive dragging and resizing of tasks |
| `taskMapping` | `any` | `undefined` | Custom mapping definition for task data structure |
| `resourceTypeField`| `string` | `undefined` | Field identifying resource row classification |
| `taskTypeField` | `string` | `undefined` | Field identifying individual task classifications |
| `rowActions` | `IKDatatableAction[]` | `[]` | Per-row action buttons |
| `bulkActions` | `IKDatatableAction[]` | `[]` | Global actions for selected rows |
| `loading` | `boolean` | `false` | Manual loading state toggle |
| `idKey` | `string` | `'id'` | Unique identifier field |
| `v-model:selectedRows` / `selectedRows` | `any[]` | `[]` | Selected resource rows |
| `v-model:selectAll` / `selectAll` | `boolean` | `false` | Global select all |
| `v-model:task` | `any` | `null` | Selected task |
| `virtualScroll` | `boolean` | `false` | Enables DOM virtualization for large resource datasets |
| `itemHeight` | `number` | `40` | Fixed height in px for each resource row |
| `viewportHeight` | `number` | `500` | Height in px of the scrollable viewport |
| `buffer` | `number` | `5` | Number of off-screen buffer rows rendered above/below |
