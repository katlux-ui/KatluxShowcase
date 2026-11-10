### `KGantt`
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | **Required** | Resource data source |
| `columns` | `ITreeViewColumn[]`| **Required** | Left-side resource columns (specify `width` like `'260px'` to maintain a fixed, stable column width across timeline zoom operations) |
| `treeColumnIndex` | `number` | `0` | Column index displaying the hierarchical tree expander |
| `startDate` | `Date \| string` | Now - 15d | Timeline start date (date mode) |
| `endDate` | `Date \| string` | Now + 45d | Timeline end date (date mode) |
| `startingPoint` | `number` | `undefined` | Timeline starting integer (numeric mode) |
| `endingPoint` | `number` | `undefined` | Timeline ending integer (numeric mode) |
| `mode` | `string` | `'date'` | Timeline mode: `'date'` or `'numeric'` |
| `snapTo` | `string` | `'day'` | Drag snapping unit |
| `editable` | `boolean` | `true` | Enables interactive dragging and resizing of tasks |
| `taskMapping` | `Record<string, string>` | `undefined` | Custom mapping definition for task data structure |
| `resourceTypeField`| `string` | `undefined` | Field identifying resource row classification |
| `taskTypeField` | `string` | `undefined` | Field identifying individual task classifications |
| `rowActions` | `IKDatatableAction[]` | `[]` | Per-row action buttons |
| `bulkActions` | `IKDatatableAction[]` | `[]` | Global actions for selected rows |
| `loading` | `boolean` | `false` | Manual loading state toggle |
| `idKey` | `string` | `'id'` | Unique identifier field |
| `v-model:selectedRows` / `selectedRows` | `Record<string, unknown>[]` | `[]` | Selected resource rows |
| `v-model:selectAll` / `selectAll` | `boolean` | `false` | Global select all |
| `v-model:unselectedRows` / `unselectedRows` | `Record<string, unknown>[]` | `[]` | Excluded row objects when selectAll is true |
| `selectAllScope` | `'page' \| 'dataset'` | `'page'` | Scope for select-all toggle. Defaults to `'dataset'` when `virtualScroll: true` |
| `v-model:filter` / `filter` | `IDataFilter \| null` | `undefined` | Active filter object forwarded down through KTreeView to KDatatable |
| `v-model:task` | `IGanttTask | null` | `null` | Selected task |
| `virtualScroll` | `boolean` | `false` | Enables DOM virtualization for large resource datasets |
| `itemHeight` | `number` | `40` | Fixed height in px for each resource row |
| `viewportHeight` | `number` | `500` | Height in px of the scrollable viewport |
| `buffer` | `number` | `5` | Number of off-screen buffer rows rendered above/below |

- **Slots**:
| Slot | Description |
| --- | --- |
| `#task` | Custom template for timeline task bars (Props: `task`, `resource`) |
| `#timeline-header` | Custom template for the timeline ruler/header |
| `#cell-[fieldName]` | Custom cell renderer for resource columns (e.g. `#cell-resource`) |
| `#header-[fieldName]` | Custom header renderer for resource columns |

- **Events**:
| Event | Payload | Description |
| --- | --- | --- |
| `@task-click` | `{ task: IGanttTask, row: Record<string, unknown> }` | Triggered when a timeline task bar is clicked (suppressed during drag/resize) |
| `@task-dblclick` | `{ task: IGanttTask, row: Record<string, unknown> }` | Triggered when a timeline task bar is double-clicked |
| `@task-contextmenu` / `@task-rightclick` | `{ event: MouseEvent, task: IGanttTask, row: Record<string, unknown>, ctrlKey: boolean, shiftKey: boolean, altKey: boolean, metaKey: boolean, clientX: number, clientY: number }` | Triggered on right-click over a timeline task bar. Includes full `event` and keyboard modifier flags for custom context menus or modifier actions. |
| `@update:task` | `{ task: IGanttTask, sourceRow: Record<string, unknown>, targetRow?: Record<string, unknown> }` | Triggered when a task bar is dragged, resized, or moved across rows and dropped |
| `@update:selectedRows` | `Record<string, unknown>[]` | Triggered when row selection checkboxes change |
| `@update:selectAll` | `boolean` | Triggered when global select all changes |
| `@update:selectAllScope`| `'page' \| 'dataset'` | Triggered when select-all scope changes |
| `@update:unselectedRows`| `Record<string, unknown>[]` | Triggered when excluded rows change |
| `@update:filter` | `(filter: IDataFilter \| null)` | Triggered when filter changes |

- **Hierarchy Prop Forwarding**:
  `KGantt` renders `KTreeView`, which in turn renders `KDatatable`. Selection state (`selectedRows`, `selectAll`, `selectAllScope`, `unselectedRows`) and query context (`filter`) are completely forwarded through the hierarchy to maintain client/server parity and consistent bulk action contracts.

- **Opening a Modal or Custom Context Menu on Task Click / Right-Click (Pug)**:
```pug
KGantt(
  :dataProvider="ganttProvider"
  :columns="columns"
  @task-click="handleTaskClick"
  @task-contextmenu="handleTaskRightClick"
)

//- Custom Context Menu or Modal
KContextMenu(v-model:isOpen="isContextMenuOpen" :x="menuPos.x" :y="menuPos.y")
  div Menu Content

KModal(v-model="isModalOpen" :title="activeTask?.title || 'Task Details'")
  p(v-if="activeTask") Task ID: \#{{ activeTask.id }}
  p(v-if="activeTask") Resource: \#{{ activeRow?.name }}
```
```typescript
const columns = [{ field: 'resource', header: 'Resource', width: '260px' }]
const isModalOpen = ref(false)
const isContextMenuOpen = ref(false)
const menuPos = ref({ x: 0, y: 0 })
const activeTask = ref<IGanttTask | null>(null)
const activeRow = ref<Record<string, unknown> | null>(null)

const handleTaskClick = ({ task, row }: { task: IGanttTask, row: Record<string, unknown> }) => {
  activeTask.value = task
  activeRow.value = row
  isModalOpen.value = true
}

const handleTaskRightClick = ({ event, task, row, ctrlKey, shiftKey, clientX, clientY }: { event: MouseEvent, task: IGanttTask, row: Record<string, unknown>, ctrlKey: boolean, shiftKey: boolean, clientX: number, clientY: number }) => {
  event.preventDefault() // Suppress browser default context menu
  activeTask.value = task
  activeRow.value = row

  if (ctrlKey || shiftKey) {
    // Modifier-specific action (e.g. multi-select or quick inspect)
    console.log('Modifier right click', { ctrlKey, shiftKey })
    return
  }

  // Position and open custom context menu
  menuPos.value = { x: clientX, y: clientY }
  isContextMenuOpen.value = true
}
```


