### `KPagination`
- **Purpose**: Pagination controls. Operates either connected directly to an `ADataProvider` or in standalone mode with two-way `v-model` binding.
- **Props**:
| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `dataProvider` | `ADataProvider` | `undefined` | Optional data provider. When provided, automatically synchronizes with provider page and page size |
| `v-model` / `modelValue` | `number` | `1` | Active page number (standalone or override) |
| `v-model:currentPage` / `currentPage` | `number` | `1` | Explicit named prop for active page number |
| `v-model:pageSize` / `pageSize` | `number` | `10` | Items per page (standalone or override) |
| `totalItems` | `number` | `undefined` | Total record count (required for standalone mode without `dataProvider`) |
| `rowCountMeta` | `IRowCountMeta \| null` | `undefined` | Structured accuracy metadata (`accuracy`, `verifiedCount`, `upperBound`, `hasMore`, `refillCapped`). Auto-read from `dataProvider` when connected; when `accuracy === 'approximate'`, hides the fixed Last button, labels totals as `N+`, drives Next from `hasMore`, and shows Continue loading when `refillCapped` is true |
| `maxVisiblePages` | `number` | `10` | Maximum numeric page buttons shown |
| `urlPageParam` | `string` | `undefined` | Optional URL query parameter name to synchronize the active page with the router (emits `update:currentPage`, `update:modelValue`, and `change` on URL navigation in controlled mode) |

> [!NOTE]
> **Mobile Pagination**: On viewports `<= 640px`, pagination controls automatically center. On viewports `<= 480px`, distant page numbers and ellipses are hidden, keeping only the active window and navigation arrows to avoid multi-line button wrapping.

- **Events / Emits**:
| Event | Payload | Description |
| --- | --- | --- |
| `@update:modelValue` | `(page: number)` | Emitted when page changes (`v-model`) |
| `@update:currentPage` | `(page: number)` | Emitted when page changes (`v-model:currentPage`) |
| `@update:pageSize` | `(size: number)` | Emitted when page size changes (`v-model:pageSize`) |
| `@change` | `(page: number)` | Emitted when page changes |
| `@load-more` | `()` | Emitted when Continue loading is clicked on a capped refill (`refillCapped: true`) |

- **Slots**:
| Slot | Scope | Description |
| --- | --- | --- |
| `#total` | `{ rowCountMeta, isApproximate, verifiedCount, totalCountLabel }` | Customizes the approximate (`N+`) / exact total count badge |
| `#refill-capped` | `{ rowCountMeta, continueLoading }` | Customizes the Continue loading button shown when `refillCapped` is true |
