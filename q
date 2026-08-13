[1mdiff --git a/KATLUX_AI_REFERENCE.md b/KATLUX_AI_REFERENCE.md[m
[1mindex ec4e5f0..329fe24 100644[m
[1m--- a/KATLUX_AI_REFERENCE.md[m
[1m+++ b/KATLUX_AI_REFERENCE.md[m
[36m@@ -31,6 +31,8 @@[m [mexport default defineNuxtConfig({[m
 | `align` | `string` | `'start'` | `'start'`, `'center'`, `'end'`, `'stretch'`, `'baseline'` | Align items |[m
 | `justify` | `string` | `'start'` | `'start'`, `'center'`, `'end'`, `'space-between'`, `'around'`, `'evenly'` | Justify content |[m
 | `noGap` | `boolean` | `false` | `true`, `false` | Remove default grid gaps |[m
[32m+[m[32m| `gap` | `string` | `'1rem'` | Any CSS gap value | Custom gap between items |[m
[32m+[m[32m| `columns` | `number \| string` | `undefined` | e.g. `4` or `'repeat(12, 1fr)'` | Grid columns layout |[m
 - **Slots**:[m
 | Slot | Scope | Description |[m
 | --- | --- | --- |[m
[36m@@ -46,6 +48,8 @@[m [mexport default defineNuxtConfig({[m
 | `noGap` | `boolean` | `true` | `true`, `false` | Remove internal padding |[m
 | `flexContent` | `boolean` | `false` | `true`, `false` | Make content area flex column |[m
 | `scrollable` | `boolean` | `false` | `true`, `false` | Enable internal scrolling |[m
[32m+[m[32m| `noBorder` | `boolean` | `false` | `true`, `false` | Hide panel border |[m
[32m+[m[32m| `height` | `string` | `undefined` | Any CSS height | Fixed panel height |[m
 - **Slots**:[m
 | Slot | Scope | Description |[m
 | --- | --- | --- |[m
[36m@@ -126,6 +130,9 @@[m [mexport default defineNuxtConfig({[m
 | `type` | `string` | `'text'` | Input type (`text`, `password`, `email`, etc.) |[m
 | `placeholder` | `string` | `''` | Ghost text |[m
 | `showClear` | `boolean` | `false` | (**Textbox only**) Show clear icon |[m
[32m+[m[32m| `disabled` | `boolean` | `false` | Disable interactions |[m
[32m+[m[32m| `readonly` | `boolean` | `false` | Make input read-only |[m
[32m+[m[32m| `maxlength` | `number` | `undefined` | Character count limit |[m
 | `rows` | `number` | `4` | (**Textarea only**) Initial height |[m
 [m
 #### `KCheckbox` / `KRadiobox`[m
[36m@@ -155,7 +162,10 @@[m [mexport default defineNuxtConfig({[m
 | --- | --- | --- | --- |[m
 | `v-model` | `string` | `''` | Note: v-model emits the **RAW** (unmasked) value |[m
 | `mask` | `string` | **Required** | Pattern (e.g., `'99/99/9999'`) |[m
[32m+[m[32m| `placeholder` | `string` | `''` | Ghost text |[m
 | `showClear` | `boolean` | `false` | Toggle clear icon |[m
[32m+[m[32m| `disabled` | `boolean` | `false` | Disable interactions |[m
[32m+[m[32m| `readonly` | `boolean` | `false` | Make input read-only |[m
 - **Mask Tokens**: `9` (Digit), `A` (Alpha Upper), `a` (Alpha Lower), `L` (Alpha), `*` (Alphanumeric).[m
 [m
 #### `KCombobox`[m
[36m@@ -168,7 +178,10 @@[m [mexport default defineNuxtConfig({[m
 | `multiSelect` | `boolean` | `false` | Allow multiple selections |[m
 | `searchbox` | `boolean` | `false` | Enable live search |[m
 | `closeOnSelect` | `boolean` | `false` | Auto-close dropdown |[m
[31m-| `maxSelectedDisplay`| `number` | `false` | Max items to show in chip format |[m
[32m+[m[32m| `maxSelectedDisplay`| `number \| string \| boolean` | `false` | Max items to show in chip format |[m
[32m+[m[32m| `disabled` | `boolean` | `false` | Disable interaction |[m
[32m+[m[32m| `placeholder` | `string` | `'select'` | Ghost text |[m
[32m+[m[32m| `visibleFields` | `string[]` | `null` | Fields to display in dropdown |[m
 [m
 #### `KDropdown`[m
 - **Props**: `v-model:isOpen` (boolean), `fullWidth` (boolean).[m
[36m@@ -177,25 +190,30 @@[m [mexport default defineNuxtConfig({[m
 - **Common Props**:[m
 | Prop | Type | Default | Description |[m
 | --- | --- | --- | --- |[m
[31m-| `v-model` | `any` | `undefined` | Primary value binding (Date, Date/Time, or Time string) |[m
[32m+[m[32m| `v-model` | `any` | `undefined` | Primary value binding |[m
[32m+[m[32m| `v-model:day` | `any` | `undefined` | Alias for `v-model` (Date/Time) |[m
 | `v-model:isOpen` | `boolean` | `false` | Controls dropdown visibility |[m
[32m+[m[32m| `format` | `string` | *Varies* | Display and mask format |[m
 | `showClear` | `boolean` | `false` | Show clear icon in the textbox |[m
 | `placeholder` | `string` | `''` | Placeholder text |[m
 | `disabled` | `boolean` | `false` | Disable interactions |[m
[32m+[m[32m| `calendarMarkedDays`| `IMarkedDay[]` | `[]` | Event dots on calendar |[m
[32m+[m[32m| `calendarDefinedDays`| `IDefinedDay[]`| `[]` | Styling for specific days |[m
 [m
 - **Component Specific Props**:[m
 | Component | Prop | Type | Default | Description |[m
 | --- | --- | --- | --- | --- |[m
[31m-| `KDatePicker` | `format` | `string` | `'MM-DD-YYYY'` | Display and mask format |[m
[31m-| `KHourPicker` | `format` | `string` | `'HH:mm'` | Display and mask format |[m
[32m+[m[32m| `KDatePicker` | `v-model:day` | `any` | `undefined` | Alias for `v-model` |[m
 | `KHourPicker` | `step` | `number` | `30` | Minute selection interval |[m
 | `KHourPicker` | `startHour` | `string` | `'00:00'` | Earliest selectable time |[m
 | `KHourPicker` | `endHour` | `string` | `undefined` | Latest selectable time |[m
[31m-| `KDateTimePicker` | `format` | `string` | `'MM-DD-YYYY HH:mm'`| Display and mask format |[m
 | `KDateTimePicker` | `timeFormat` | `string` | `'HH:mm'` | Internal time list format |[m
 | `KDateTimePicker` | `timeStep` | `number` | `30` | Minute selection interval |[m
[31m-| `KDatePicker/Time` | `calendarMarkedDays`| `IMarkedDay[]` | `[]` | Event dots on calendar |[m
[31m-| `KDatePicker/Time` | `calendarDefinedDays`| `IDefinedDay[]`| `[]` | Styling for specific days |[m
[32m+[m
[32m+[m[32m#### 2.2.1 Calendar Customization (Shared)[m
[32m+[m[32m`KDatePicker`, `KDateTimePicker`, and `KCalendar` all support advanced customization via these props:[m
[32m+[m[32m- **`calendarMarkedDays`**: Highlighting specific dates with dots.[m
[32m+[m[32m- **`calendarDefinedDays`**: Applying custom styles (e.g., coloring weekends) or disabling specific days.[m
 [m
 ---[m
 [m
[36m@@ -208,9 +226,14 @@[m [mexport default defineNuxtConfig({[m
 | `dataProvider` | `ADataProvider` | **Required** | Reactive data engine |[m
 | `visibleFields` | `string[]` | `null` | Array of keys to show (null = all) |[m
 | `columnHeaders` | `Record<string, string>` | `{}` | Maps field keys to human-readable labels |[m
[31m-| `columnWidths` | `Record<string, string>` | `{}` | Maps field keys to CSS widths (e.g. { name: '200px' }) |[m
[32m+[m[32m| `columnWidths` | `Record<string, string>` | `{}` | Maps field keys to CSS widths |[m
 | `rowActions` | `IKDatatableAction[]` | `[]` | Per-row action buttons |[m
 | `bulkActions` | `IKDatatableAction[]` | `[]` | Global actions for selected rows |[m
[32m+[m[32m| `loading` | `boolean` | `false` | Manual loading state toggle |[m
[32m+[m[32m| `multiSelect` | `boolean` | `false` | Enable row checkboxes |[m
[32m+[m[32m| `selectable` | `boolean` | `false` | Enable row clicking for selection |[m
[32m+[m[32m| `idKey` | `string` | `'id'` | Unique identifier field |[m
[32m+[m[32m| `noDataText` | `string` | `'No data found'` | Message when dataset is empty |[m
 - **Slots**:[m
 | Slot | Scope | Description |[m
 | --- | --- | --- |[m
[36m@@ -236,11 +259,12 @@[m [mexport default defineNuxtConfig({[m
 | `columns` | `ITreeViewColumn[]`| **Required** | Left-side resource columns |[m
 | `startDate` | `Date \| string` | Now - 15d | Timeline start |[m
 | `endDate` | `Date \| string` | Now + 45d | Timeline end |[m
[31m-| `taskMapping` | `object` | See logic | Mapping for task fields |[m
 | `mode` | `string` | `'date'` | `'date'` or `'numeric'` |[m
 | `snapTo` | `string` | `'day'` | Drag snapping |[m
 | `rowActions` | `IRowAction[]` | `[]` | Per-row action buttons |[m
 | `bulkActions` | `IKDatatableAction[]` | `[]` | Global actions for selected rows |[m
[32m+[m[32m| `loading` | `boolean` | `false` | Manual loading state toggle |[m
[32m+[m[32m| `idKey` | `string` | `'id'` | Unique identifier field |[m
 [m
 #### `KPagination`[m
 - **Props**: `dataProvider` (Required). Synchronizes with the provider's `currentPage` and `pageSize`.[m
[36m@@ -273,6 +297,10 @@[m [mexport default defineNuxtConfig({[m
 | `parentKey` | `string` | `'parentId'` | Parent reference field |[m
 | `rowActions` | `IRowAction[]` | `[]` | Per-row action menu |[m
 | `bulkActions` | `IKDatatableAction[]` | `[]` | Global actions for selected rows |[m
[32m+[m[32m| `loading` | `boolean` | `false` | Manual loading state toggle |[m
[32m+[m[32m| `multiSelect` | `boolean` | `false` | Enable node checkboxes |[m
[32m+[m[32m| `selectable` | `boolean` | `false` | Enable node clicking for selection |[m
[32m+[m[32m| `searchtext` | `string` | `''` | Live filtering text |[m
 [m
 #### `KTree`[m
 - **Purpose**: Hierarchical data display with toggle support.[m
[1mdiff --git a/package-lock.json b/package-lock.json[m
[1mindex 3571533..005994e 100644[m
[1m--- a/package-lock.json[m
[1m+++ b/package-lock.json[m
[36m@@ -10140,7 +10140,7 @@[m
 		},[m
 		"packages/katlux-block-charts": {[m
 			"name": "@katlux/block-charts",[m
[31m-			"version": "0.1.0-beta.39",[m
[32m+[m			[32m"version": "0.1.0-beta.40",[m
 			"license": "MIT",[m
 			"dependencies": {[m
 				"@katlux/providers": "*",[m
[36m@@ -10152,7 +10152,7 @@[m
 		},[m
 		"packages/katlux-block-ecommerce": {[m
 			"name": "@katlux/block-ecommerce",[m
[31m-			"version": "0.1.0-beta.39",[m
[32m+[m			[32m"version": "0.1.0-beta.40",[m
 			"license": "MIT",[m
 			"dependencies": {[m
 				"@katlux/providers": "*",[m
[36m@@ -10190,7 +10190,7 @@[m
 		},[m
 		"packages/katlux-preset-modern": {[m
 			"name": "@katlux/preset-modern",[m
[31m-			"version": "0.1.0-beta.39",[m
[32m+[m			[32m"version": "0.1.0-beta.40",[m
 			"license": "MIT",[m
 			"dependencies": {[m
 				"@katlux/toolkit": "*",[m
[36m@@ -10199,12 +10199,12 @@[m
 		},[m
 		"packages/katlux-providers": {[m
 			"name": "@katlux/providers",[m
[31m-			"version": "0.1.0-beta.46",[m
[32m+[m			[32m"version": "0.1.0-beta.47",[m
 			"license": "MIT"[m
 		},[m
 		"packages/katlux-toolkit": {[m
 			"name": "@katlux/toolkit",[m
[31m-			"version": "0.1.0-beta.45",[m
[32m+[m			[32m"version": "0.1.0-beta.46",[m
 			"license": "MIT",[m
 			"dependencies": {[m
 				"@katlux/providers": "*",[m
[1mdiff --git a/packages/katlux-block-charts/package.json b/packages/katlux-block-charts/package.json[m
[1mindex f1d4a07..c771b48 100644[m
[1m--- a/packages/katlux-block-charts/package.json[m
[1m+++ b/packages/katlux-block-charts/package.json[m
[36m@@ -1,6 +1,6 @@[m
 {[m
 	"name": "@katlux/block-charts",[m
[31m-	"version": "0.1.0-beta.39",[m
[32m+[m	[32m"version": "0.1.0-beta.40",[m
 	"description": "Pre-built charting block components for Katlux toolkit",[m
 	"author": "Katlux",[m
 	"license": "MIT",[m
[1mdiff --git a/packages/katlux-block-ecommerce/package.json b/packages/katlux-block-ecommerce/package.json[m
[1mindex 946a174..1c01f57 100644[m
[1m--- a/packages/katlux-block-ecommerce/package.json[m
[1m+++ b/packages/katlux-block-ecommerce/package.json[m
[36m@@ -1,6 +1,6 @@[m
 {[m
 	"name": "@katlux/block-ecommerce",[m
[31m-	"version": "0.1.0-beta.39",[m
[32m+[m	[32m"version": "0.1.0-beta.40",[m
 	"description": "Pre-built eCommerce block components for Katlux toolkit",[m
 	"author": "Katlux",[m
 	"license": "MIT",[m
[1mdiff --git a/packages/katlux-preset-modern/package.json b/packages/katlux-preset-modern/package.json[m
[1mindex fe20a3c..e592148 100644[m
[1m--- a/packages/katlux-preset-modern/package.json[m
[1m+++ b/packages/katlux-preset-modern/package.json[m
[36m@@ -1,6 +1,6 @@[m
 {[m
 	"name": "@katlux/preset-modern",[m
[31m-	"version": "0.1.0-beta.39",[m
[32m+[m	[32m"version": "0.1.0-beta.40",[m
 	"description": "Modern default design preset and styling variables for Katlux components",[m
 	"author": "Katlux",[m
 	"license": "MIT",[m
[1mdiff --git a/packages/katlux-providers/package.json b/packages/katlux-providers/package.json[m
[1mindex 79b0fc7..1dda91c 100644[m
[1m--- a/packages/katlux-providers/package.json[m
[1m+++ b/packages/katlux-providers/package.json[m
[36m@@ -1,6 +1,6 @@[m
 {[m
 	"name": "@katlux/providers",[m
[31m-	"version": "0.1.0-beta.46",[m
[32m+[m	[32m"version": "0.1.0-beta.47",[m
 	"description": "Core data calculation and caching providers for the Katlux ecosystem",[m
 	"author": "Katlux",[m
 	"license": "MIT",[m
[1mdiff --git a/packages/katlux-toolkit/package.json b/packages/katlux-toolkit/package.json[m
[1mindex b7e5736..5e132b8 100644[m
[1m--- a/packages/katlux-toolkit/package.json[m
[1m+++ b/packages/katlux-toolkit/package.json[m
[36m@@ -1,6 +1,6 @@[m
 {[m
 	"name": "@katlux/toolkit",[m
[31m-	"version": "0.1.0-beta.45",[m
[32m+[m	[32m"version": "0.1.0-beta.46",[m
 	"description": "Core UI toolkit and utilities for the Katlux ecosystem",[m
 	"author": "Katlux",[m
 	"license": "MIT",[m
[1mdiff --git a/packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.global.vue b/packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.global.vue[m
[1mindex 9afbdac..e420fab 100644[m
[1m--- a/packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.global.vue[m
[1m+++ b/packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.global.vue[m
[36m@@ -38,9 +38,15 @@[m [mconst templateProps = computed(() => ({[m
 	calendarDefinedDays: props.calendarDefinedDays,[m
 	calendarMarkedDays: props.calendarMarkedDays,[m
 	textboxClicked,[m
[32m+[m	[32monClear: handleClear,[m
 	dateSelected: handleDateSelected[m
 }))[m
 [m
[32m+[m[32mconst handleClear = () => {[m
[32m+[m	[32m_date.value = ''[m
[32m+[m	[32mmaskedModel.value = ''[m
[32m+[m[32m}[m
[32m+[m
 const updateMaskedModel = (val: string) => { maskedModel.value = val }[m
 const updateCalendarShow = (val: boolean) => { calendarShow.value = val }[m
 [m
[36m@@ -51,8 +57,15 @@[m [mconst handleDateSelected = (date: Date) => {[m
 [m
 // Watch internal _date and emit updates[m
 watch(_date, (newDate) => {[m
[31m-	emit('update:day', newDate)[m
[31m-	emit('update:modelValue', newDate)[m
[32m+[m	[32m// Value comparison guard to avoid loops[m
[32m+[m	[32mconst d1 = newDate instanceof Date ? newDate.getTime() : new Date(newDate).getTime()[m
[32m+[m	[32mconst d2 = props.modelValue instanceof Date ? props.modelValue.getTime() : new Date(props.modelValue || '').getTime()[m
[32m+[m	[32mconst d3 = props.day instanceof Date ? props.day.getTime() : new Date(props.day || '').getTime()[m
[32m+[m[41m	[m
[32m+[m	[32mif (d1 !== d2 && d1 !== d3) {[m
[32m+[m		[32memit('update:day', newDate)[m
[32m+[m		[32memit('update:modelValue', newDate)[m
[32m+[m	[32m}[m
 })[m
 [m
 // Watch internal calendarShow and emit update:isOpen[m
[1mdiff --git a/packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.logic.ts b/packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.logic.ts[m
[1mindex 83ec98f..8a33f84 100644[m
[1m--- a/packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.logic.ts[m
[1m+++ b/packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.logic.ts[m
[36m@@ -2,7 +2,7 @@[m [mimport { ref, watch, onMounted, computed, type PropType } from 'vue'[m
 import type {[m
 	IMarkedDay,[m
 	IDefinedDay,[m
[31m-} from '@katlux/toolkit/components/KCalendar/types.ts'[m
[32m+[m[32m} from '../KCalendar/types'[m
 [m
 export interface KDatePickerProps {[m
 	format: string[m
[36m@@ -53,7 +53,9 @@[m [mexport function useKDatePickerLogic(props: KDatePickerProps) {[m
 	// Watch maskedModel to sync back to _date when user types[m
 	watch(maskedModel, (newVal) => {[m
 		if (newVal === '') {[m
[31m-			_date.value = ''[m
[32m+[m			[32mif (_date.value !== '') {[m
[32m+[m				[32m_date.value = ''[m
[32m+[m			[32m}[m
 			return[m
 		}[m
 [m
[36m@@ -80,7 +82,11 @@[m [mexport function useKDatePickerLogic(props: KDatePickerProps) {[m
 		if (month.length === 2 && day.length === 2 && year.length === 4) {[m
 			const d = new Date(parseInt(year), parseInt(month) - 1, parseInt(day))[m
 			if (!isNaN(d.getTime())) {[m
[31m-				_date.value = d[m
[32m+[m				[32m// Comparison guard[m
[32m+[m				[32mconst oldTime = _date.value instanceof Date ? _date.value.getTime() : new Date(_date.value).getTime()[m
[32m+[m				[32mif (d.getTime() !== oldTime) {[m
[32m+[m					[32m_date.value = d[m
[32m+[m				[32m}[m
 			}[m
 		}[m
 	})[m
[36m@@ -135,16 +141,26 @@[m [mexport function useKDatePickerLogic(props: KDatePickerProps) {[m
 	// Watch for external changes to day prop[m
 	watch(() => props.day, (newDay) => {[m
 		if (newDay) {[m
[31m-			_date.value = newDay[m
[31m-			syncMaskedModel(newDay)[m
[32m+[m			[32mconst d1 = newDay instanceof Date ? newDay.getTime() : new Date(newDay).getTime()[m
[32m+[m			[32mconst d2 = _date.value instanceof Date ? _date.value.getTime() : new Date(_date.value).getTime()[m
[32m+[m
[32m+[m			[32mif (d1 !== d2) {[m
[32m+[m				[32m_date.value = newDay[m
[32m+[m				[32msyncMaskedModel(newDay)[m
[32m+[m			[32m}[m
 		}[m
 	})[m
 [m
 	// Watch for external changes to modelValue prop[m
 	watch(() => props.modelValue, (newVal) => {[m
 		if (newVal) {[m
[31m-			_date.value = newVal[m
[31m-			syncMaskedModel(newVal)[m
[32m+[m			[32mconst d1 = newVal instanceof Date ? newVal.getTime() : new Date(newVal).getTime()[m
[32m+[m			[32mconst d2 = _date.value instanceof Date ? _date.value.getTime() : new Date(_date.value).getTime()[m
[32m+[m
[32m+[m			[32mif (d1 !== d2) {[m
[32m+[m				[32m_date.value = newVal[m
[32m+[m				[32msyncMaskedModel(newVal)[m
[32m+[m			[32m}[m
 		}[m
 	})[m
 [m
[1mdiff --git a/packages/katlux-toolkit/src/runtime/components/KDateTimePicker/KDateTimePicker.global.vue b/packages/katlux-toolkit/src/runtime/components/KDateTimePicker/KDateTimePicker.global.vue[m
[1mindex 6d7b501..e83a991 100644[m
[1m--- a/packages/katlux-toolkit/src/runtime/components/KDateTimePicker/KDateTimePicker.global.vue[m
[1m+++ b/packages/katlux-toolkit/src/runtime/components/KDateTimePicker/KDateTimePicker.global.vue[m
[36m@@ -42,16 +42,37 @@[m [mconst templateProps = computed(() => ({[m
 	calendarMarkedDays: props.calendarMarkedDays,[m
 	showClear: props.showClear,[m
 	textboxClicked,[m
[32m+[m	[32monClear: handleClear,[m
 	dateSelected,[m
 	timeSelected,[m
 }))[m
 [m
[32m+[m[32mconst handleClear = () => {[m
[32m+[m	[32m_date.value = ''[m
[32m+[m	[32m_time.value = ''[m
[32m+[m	[32mmaskedModel.value = ''[m
[32m+[m[32m}[m
[32m+[m
 const updateMaskedModel = (val: string) => { maskedModel.value = val }[m
 const updateCalendarShow = (val: boolean) => { calendarShow.value = val }[m
 [m
 // Watch internal _date and emit update:modelValue[m
 watch(_date, (newDate) => {[m
[31m-	emit('update:modelValue', newDate)[m
[32m+[m	[32mif (!newDate) {[m
[32m+[m		[32mif (props.modelValue || props.day) {[m
[32m+[m			[32memit('update:modelValue', '')[m
[32m+[m		[32m}[m
[32m+[m		[32mreturn[m
[32m+[m	[32m}[m
[32m+[m
[32m+[m	[32m// Value comparison guard to avoid loops[m
[32m+[m	[32mconst d1 = newDate instanceof Date ? newDate.getTime() : new Date(newDate).getTime()[m
[32m+[m	[32mconst d2 = props.modelValue instanceof Date ? props.modelValue.getTime() : new Date(props.modelValue || '').getTime()[m
[32m+[m	[32mconst d3 = props.day instanceof Date ? props.day.getTime() : new Date(props.day || '').getTime()[m
[32m+[m[41m	[m
[32m+[m	[32mif (d1 !== d2 && d1 !== d3) {[m
[32m+[m		[32memit('update:modelValue', newDate)[m
[32m+[m	[32m}[m
 })[m
 [m
 // Watch internal calendarShow and emit update:isOpen[m
[1mdiff --git a/packages/katlux-toolkit/src/runtime/components/KDateTimePicker/KDateTimePicker.logic.ts b/packages/katlux-toolkit/src/runtime/components/KDateTimePicker/KDateTimePicker.logic.ts[m
[1mindex 42eb0e2..df8c29c 100644[m
[1m--- a/packages/katlux-toolkit/src/runtime/components/KDateTimePicker/KDateTimePicker.logic.ts[m
[1m+++ b/packages/katlux-toolkit/src/runtime/components/KDateTimePicker/KDateTimePicker.logic.ts[m
[36m@@ -2,7 +2,7 @@[m [mimport { ref, watch, onMounted, computed, type PropType } from 'vue'[m
 import type {[m
 	IMarkedDay,[m
 	IDefinedDay,[m
[31m-} from '@katlux/toolkit/components/KCalendar/types.ts'[m
[32m+[m[32m} from '../KCalendar/types'[m
 [m
 export interface KDateTimePickerProps {[m
 	format?: string[m
[36m@@ -64,8 +64,10 @@[m [mexport function useKDateTimePickerLogic(props: KDateTimePickerProps) {[m
 	// Watch maskedModel to sync back when user types[m
 	watch(maskedModel, (newVal) => {[m
 		if (newVal === '') {[m
[31m-			_date.value = ''[m
[31m-			_time.value = ''[m
[32m+[m			[32mif (_date.value !== '') {[m
[32m+[m				[32m_date.value = ''[m
[32m+[m				[32m_time.value = ''[m
[32m+[m			[32m}[m
 			return[m
 		}[m
 [m
[36m@@ -100,10 +102,16 @@[m [mexport function useKDateTimePickerLogic(props: KDateTimePickerProps) {[m
 			if (hours.length === 2 && minutes.length === 2) {[m
 				d.setHours(parseInt(hours))[m
 				d.setMinutes(parseInt(minutes))[m
[31m-				_time.value = `${hours}:${minutes}`[m
 			}[m
 			if (!isNaN(d.getTime())) {[m
[31m-				_date.value = d[m
[32m+[m				[32m// Comparison guard[m
[32m+[m				[32mconst oldTime = _date.value instanceof Date ? _date.value.getTime() : new Date(_date.value).getTime()[m
[32m+[m				[32mif (d.getTime() !== oldTime) {[m
[32m+[m					[32m_date.value = d[m
[32m+[m					[32mif (hours.length === 2 && minutes.length === 2) {[m
[32m+[m						[32m_time.value = `${hours}:${minutes}`[m
[32m+[m					[32m}[m
[32m+[m				[32m}[m
 			}[m
 		}[m
 	})[m
[36m@@ -206,11 +214,25 @@[m [mexport function useKDateTimePickerLogic(props: KDateTimePickerProps) {[m
 	}[m
 [m
 	watch(() => props.modelValue, (newVal) => {[m
[31m-		syncValue(newVal)[m
[32m+[m		[32mif (newVal) {[m
[32m+[m			[32mconst d1 = newVal instanceof Date ? newVal.getTime() : new Date(newVal).getTime()[m
[32m+[m			[32mconst d2 = _date.value instanceof Date ? _date.value.getTime() : new Date(_date.value).getTime()[m
[32m+[m
[32m+[m			[32mif (d1 !== d2) {[m
[32m+[m				[32msyncValue(newVal)[m
[32m+[m			[32m}[m
[32m+[m		[32m}[m
 	})[m
 [m
 	watch(() => props.day, (newDay) => {[m
[31m-		syncValue(newDay)[m
[32m+[m		[32mif (newDay) {[m
[32m+[m			[32mconst d1 = newDay instanceof Date ? newDay.getTime() : new Date(newDay).getTime()[m
[32m+[m			[32mconst d2 = _date.value instanceof Date ? _date.value.getTime() : new Date(_date.value).getTime()[m
[32m+[m
[32m+[m			[32mif (d1 !== d2) {[m
[32m+[m				[32msyncValue(newDay)[m
[32m+[m			[32m}[m
[32m+[m		[32m}[m
 	})[m
 [m
 	watch(() => props.isOpen, (newVal) => {[m
[1mdiff --git a/packages/katlux-toolkit/src/runtime/presets/default/components/KDatePicker/KDatePicker.vue b/packages/katlux-toolkit/src/runtime/presets/default/components/KDatePicker/KDatePicker.vue[m
[1mindex 6f4b34e..44193b1 100644[m
[1m--- a/packages/katlux-toolkit/src/runtime/presets/default/components/KDatePicker/KDatePicker.vue[m
[1m+++ b/packages/katlux-toolkit/src/runtime/presets/default/components/KDatePicker/KDatePicker.vue[m
[36m@@ -23,7 +23,7 @@[m [mconst props = defineProps<{[m
 	calendarDefinedDays: IDefinedDay[][m
 	calendarMarkedDays: IMarkedDay[][m
 	textboxClicked: () => void[m
[31m-	onClear: () => void[m
[32m+[m	[32monClear?: () => void[m
 	dateSelected: (date: Date) => void[m
 }>()[m
 [m
[1mdiff --git a/packages/katlux-toolkit/src/runtime/presets/default/components/KDateTimePicker/KDateTimePicker.vue b/packages/katlux-toolkit/src/runtime/presets/default/components/KDateTimePicker/KDateTimePicker.vue[m
[1mindex 0f2bb34..0341f99 100644[m
[1m--- a/packages/katlux-toolkit/src/runtime/presets/default/components/KDateTimePicker/KDateTimePicker.vue[m
[1m+++ b/packages/katlux-toolkit/src/runtime/presets/default/components/KDateTimePicker/KDateTimePicker.vue[m
[36m@@ -30,7 +30,7 @@[m [mconst props = defineProps<{[m
 	calendarMarkedDays: IMarkedDay[][m
 	showClear: boolean[m
 	textboxClicked: () => void[m
[31m-	onClear: () => void[m
[32m+[m	[32monClear?: () => void[m
 	dateSelected: (date: Date) => void[m
 	timeSelected: (time: string) => void[m
 }>()[m
[1mdiff --git a/packages/katlux-toolkit/src/runtime/presets/default/components/KDropdown/KDropdown.vue b/packages/katlux-toolkit/src/runtime/presets/default/components/KDropdown/KDropdown.vue[m
[1mindex 24ea8ba..53ab872 100644[m
[1m--- a/packages/katlux-toolkit/src/runtime/presets/default/components/KDropdown/KDropdown.vue[m
[1m+++ b/packages/katlux-toolkit/src/runtime/presets/default/components/KDropdown/KDropdown.vue[m
[36m@@ -1,6 +1,6 @@[m
 <template lang="pug">[m
 Teleport(to="body")[m
[31m-	.KDropdown(v-if="open" v-click-outside="clickoutside" :style="dialogStyle")[m
[32m+[m	[32m.KDropdown(v-if="open" v-click-outside="clickoutside" :style="dialogStyle" v-bind="$attrs")[m
 		KPanel.KDropdown-container(:class="{'fullWidth': fullWidth}")[m
 			slot[m
 </template>[m
[36m@@ -8,6 +8,10 @@[m [mTeleport(to="body")[m
 <script lang="ts" setup>[m
 import { computed } from 'vue'[m
 [m
[32m+[m[32mdefineOptions({[m
[32m+[m	[32minheritAttrs: false[m
[32m+[m[32m})[m
[32m+[m
 const props = defineProps<{[m
 	open: boolean[m
 	fullWidth: boolean[m
