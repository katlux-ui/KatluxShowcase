import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs'
import { resolve, join } from 'path'

const ROOT_DIR = resolve(process.cwd())
const COMP_SKILL_PATH = resolve(ROOT_DIR, '.agents/skills/katlux-components/SKILL.md')
const PROV_SKILL_PATH = resolve(ROOT_DIR, '.agents/skills/katlux-providers/SKILL.md')

const COMP_DIR = resolve(ROOT_DIR, '.agents/skills/katlux-components/components')
const PROV_DIR = resolve(ROOT_DIR, '.agents/skills/katlux-providers/providers')

mkdirSync(COMP_DIR, { recursive: true })
mkdirSync(PROV_DIR, { recursive: true })

console.log('Splitting katlux-components and katlux-providers...')

// ── 1. SPLIT KATLUX-COMPONENTS ───────────────────────────────────────────────
const compRaw = readFileSync(COMP_SKILL_PATH, 'utf-8')
const compLines = compRaw.split(/\r?\n/)

// Extract sections based on ### `K...` or ### MultiTabs etc.
const componentFiles = {}
let currentFile = null
let currentLines = []

const componentHeaders = [
	{ match: /^###\s*`KLayout`/, file: 'KLayout.md' },
	{ match: /^###\s*`KGrid`/, file: 'KGrid.md' },
	{ match: /^###\s*`KPanel`/, file: 'KPanel.md' },
	{ match: /^###\s*`KAccordion`/, file: 'KAccordion.md' },
	{ match: /^###\s*`KTabs`/, file: 'KTabs.md' },
	{ match: /^###\s*`KMultiTabs`/, file: 'KMultiTabs.md' },
	{ match: /^###\s*`KModal`/, file: 'KModal.md' },
	{ match: /^###\s*`KLoader`/, file: 'KLoader.md' },
	{ match: /^###\s*`KTooltip`/, file: 'KTooltip.md' },
	{ match: /^###\s*`KButton`/, file: 'KButton.md' },
	{ match: /^###\s*`KTextbox`/, file: 'KTextbox.md' },
	{ match: /^###\s*`KCheckbox`/, file: 'KCheckbox.md' },
	{ match: /^###\s*`KSlider`/, file: 'KSlider.md' },
	{ match: /^###\s*`KMaskTextbox`/, file: 'KMaskTextbox.md' },
	{ match: /^###\s*`KCombobox`/, file: 'KCombobox.md' },
	{ match: /^###\s*`KCompositeInput`/, file: 'KCompositeInput.md' },
	{ match: /^###\s*`KDropdown`/, file: 'KDropdown.md' },
	{ match: /^###\s*`KDatePicker`/, file: 'KDatePicker.md' },
	{ match: /^###\s*2\.2\.1\s*Unified Calendar Customization/, file: 'calendar-customization.md' },
	{ match: /^###\s*2\.2\.2\s*Form & Input Validation/, file: 'form-validation.md' },
	{ match: /^###\s*`KDatatable`$/, file: 'KDatatable.md' },
	{ match: /^###\s*`KCalendar`/, file: 'KCalendar.md' },
	{ match: /^###\s*`KGantt`/, file: 'KGantt.md' },
	{ match: /^###\s*`KPagination`/, file: 'KPagination.md' },
	{ match: /^###\s*`KDataIterator`/, file: 'KDataIterator.md' },
	{ match: /^###\s*`KTreeView`/, file: 'KTreeView.md' },
	{ match: /^###\s*`KTree`$/, file: 'KTree.md' },
	{ match: /^###\s*`KTreePicker`/, file: 'KTreePicker.md' },
	{ match: /^###\s*`KHourSelect`/, file: 'KHourSelect.md' },
	{ match: /^###\s*`KContextMenu`/, file: 'KContextMenu.md' },
	{ match: /^###\s*`KIcon`/, file: 'KIcon.md' },
	{ match: /^###\s*`KAlert`/, file: 'KAlert.md' },
	{ match: /^###\s*`KToast`/, file: 'KToast.md' },
	{ match: /^###\s*Global Notification Queue/, file: 'useToast.md' },
	{ match: /^###\s*`KBulkActions`/, file: 'KBulkActions.md' },
	{ match: /^###\s*`KTree` Item Customization/, file: 'tree-customization.md' },
	{ match: /^###\s*`KDatatable` Cell Customization/, file: 'datatable-customization.md' },
	{ match: /^###\s*`KProductList`/, file: 'KProductList.md' },
	{ match: /^###\s*`KLineChart`/, file: 'KLineChart.md' },
	{ match: /^###\s*`KAreaChart`/, file: 'KAreaChart.md' },
	{ match: /^###\s*`KBarChart`/, file: 'KBarChart.md' },
	{ match: /^###\s*`KPieChart`/, file: 'KPieChart.md' },
	{ match: /^###\s*`KScatterChart`/, file: 'KScatterChart.md' },
	{ match: /^###\s*`KHeatMap`/, file: 'KHeatMap.md' },
	{ match: /^###\s*`v-click-outside`/, file: 'directives.md' },
	{ match: /^###\s*Form Validation Directives/, file: 'validation-directives.md' },
]

for (const line of compLines) {
	const matchedHeader = componentHeaders.find(h => h.match.test(line))
	if (matchedHeader) {
		if (currentFile && currentLines.length > 0) {
			componentFiles[currentFile] = currentLines.join('\n').trim()
		}
		currentFile = matchedHeader.file
		currentLines = [line]
	} else if (currentFile) {
		currentLines.push(line)
	}
}
if (currentFile && currentLines.length > 0) {
	componentFiles[currentFile] = currentLines.join('\n').trim()
}

// Write out all individual component files
for (const [filename, content] of Object.entries(componentFiles)) {
	writeFileSync(join(COMP_DIR, filename), content + '\n', 'utf-8')
	console.log(`  ✔ components/${filename}`)
}

console.log(`\nGenerated ${Object.keys(componentFiles).length} atomic component skill files.`)

// ── 2. SPLIT KATLUX-PROVIDERS ────────────────────────────────────────────────
const provRaw = readFileSync(PROV_SKILL_PATH, 'utf-8')
const provLines = provRaw.split(/\r?\n/)

const providerHeaders = [
	{ match: /^##\s*3\.1\.\s*Core Types/, file: 'types.md' },
	{ match: /^##\s*3\.2\.\s*Base Class:\s*`ADataProvider`/, file: 'ADataProvider.md' },
	{ match: /^##\s*3\.2\.1\.\s*Vue 3 Integration:\s*`useDataProvider`/, file: 'useDataProvider.md' },
	{ match: /^##\s*3\.2\.2\.\s*React 18\+\s*Integration/, file: 'react-integration.md' },
	{ match: /^###\s*`CFlatClientDataProvider`/, file: 'CFlatClientDataProvider.md' },
	{ match: /^###\s*`CTreeClientDataProvider`/, file: 'CTreeClientDataProvider.md' },
	{ match: /^###\s*`CAPIFlatClientDataProvider`/, file: 'CAPIFlatClientDataProvider.md' },
	{ match: /^###\s*`CAPIFlatServerDataProvider`/, file: 'CAPIFlatServerDataProvider.md' },
	{ match: /^###\s*`CFlatServerDataProvider`/, file: 'CFlatServerDataProvider.md' },
	{ match: /^###\s*`CTreeServerDataProvider`/, file: 'CTreeServerDataProvider.md' },
	{ match: /^###\s*Provider Testing & `nuxtAppCompat` Isolation/, file: 'testing-isolation.md' },
	{ match: /^###\s*`RequestProvider`/, file: 'RequestProvider.md' },
	{ match: /^###\s*`RequestQueue`/, file: 'RequestQueue.md' },
	{ match: /^###\s*`KatluxIndexedDB`/, file: 'KatluxIndexedDB.md' },
	{ match: /^###\s*`EncryptionProvider`/, file: 'encryption.md' },
	{ match: /^###\s*`CacheProvider`/, file: 'caching.md' },
	{ match: /^##\s*3\.7\.\s*Auto-Imported Composables/, file: 'composables.md' },
	{ match: /^##\s*3\.8\.\s*API Communication Protocol/, file: 'api-protocol.md' },
]

const providerFiles = {}
let currentProvFile = null
let currentProvLines = []

for (const line of provLines) {
	const matchedHeader = providerHeaders.find(h => h.match.test(line))
	if (matchedHeader) {
		if (currentProvFile && currentProvLines.length > 0) {
			providerFiles[currentProvFile] = currentProvLines.join('\n').trim()
		}
		currentProvFile = matchedHeader.file
		currentProvLines = [line]
	} else if (currentProvFile) {
		currentProvLines.push(line)
	}
}
if (currentProvFile && currentProvLines.length > 0) {
	providerFiles[currentProvFile] = currentProvLines.join('\n').trim()
}

for (const [filename, content] of Object.entries(providerFiles)) {
	writeFileSync(join(PROV_DIR, filename), content + '\n', 'utf-8')
	console.log(`  ✔ providers/${filename}`)
}

console.log(`\nGenerated ${Object.keys(providerFiles).length} atomic provider skill files.`)
