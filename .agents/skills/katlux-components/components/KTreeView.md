### `KTreeView`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | **Required** | Must be a Tree provider |
| `columns` | `ITreeViewColumn[]`| **Required** | Column definitions |
| `treeColumnIndex` | `number` | `0` | Which column gets the expander |
| `idKey` | `string` | `'id'` | Unique ID field |
| `parentKey` | `string` | `'parentId'` | Parent reference field |
| `expandedByDefault`| `boolean` | `false` | Whether branch nodes are expanded by default |
| `v-model:expandedNodes` / `expandedNodes` | `(string \| number)[]` | `[]` | Array of expanded node IDs with two-way binding |
| `rowActions` | `IKDatatableAction[]` | `[]` | Per-row action menu |
| `bulkActions` | `IKDatatableAction[]` | `[]` | Global actions for selected rows |
| `selectedRows` | `Record<string, unknown>[]` | `[]` | Currently selected rows (supports `v-model:selectedRows`) |
| `selectAll` | `boolean` | `false` | Header select-all state (supports `v-model:selectAll`) |
| `selectAllScope` | `'page' \| 'dataset'` | `'page'` | Scope for select-all toggle. Defaults to `'dataset'` when `virtualScroll: true` |
| `unselectedRows` | `Record<string, unknown>[]` | `[]` | Excluded row objects when selectAll is true (supports `v-model:unselectedRows`) |
| `v-model:filter` / `filter` | `IDataFilter \| null` | `undefined` | Active filter object forwarded to datatable and bulk actions |
| `virtualScroll` | `boolean` | `false` | Enables virtual DOM scrolling |
| `itemHeight` | `number` | `40` | Row height in pixels for virtualization |
| `viewportHeight` | `number` | `500` | Viewport container height in pixels |
| `loading` | `boolean` | `false` | Manual loading state toggle |
| `multiSelect` | `boolean` | `false` | Enable node checkboxes |
| `selectable` | `boolean` | `false` | Enable node clicking for selection |
| `searchtext` | `string` | `''` | Live filtering text |
- **Events / Emits**:
| Event | Payload | Description |
| --- | --- | --- |
| `@update:expandedNodes` | `value: (string \| number)[]` | Emitted when node expansion changes (`v-model:expandedNodes`) |
| `@update:selectedRows` | `value: Record<string, unknown>[]` | Emitted when row selection changes (`v-model:selectedRows`) |
| `@update:selectAll` | `value: boolean` | Emitted when select-all state toggles (`v-model:selectAll`) |
| `@update:selectAllScope`| `value: 'page' \| 'dataset'` | Emitted when select-all scope changes |
| `@update:unselectedRows`| `value: any[]` | Emitted when excluded rows change |
| `@update:filter` | `(filter: IDataFilter \| null)` | Emitted when filter changes |

- **Prop Forwarding to Internal KDatatable**:
  `KTreeView` embeds `KDatatable` under the hood. All selection state (`selectedRows`, `selectAll`, `selectAllScope`, `unselectedRows`) and query context (`filter`) are seamlessly forwarded down to ensure full client/server parity and consistent bulk action contracts.
- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#cell-[field]` | `{ row: Record<string, unknown>, field: string, value: unknown }` | Custom cell renderer for a column |
| `#header-[field]` | `{ field: string }` | Custom header renderer for a column |
