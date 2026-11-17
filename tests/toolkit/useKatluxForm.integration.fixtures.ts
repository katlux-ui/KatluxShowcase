import { vi } from 'vitest'
import { clearPresetComponentCache } from '../../packages/katlux-toolkit/src/runtime/composables/usePresetComponent'

// Import real K* global components (which dynamically bind and render their real default presets)
import KTextbox from '../../packages/katlux-toolkit/src/runtime/components/KTextbox/KTextbox.global.vue'
import KTextarea from '../../packages/katlux-toolkit/src/runtime/components/KTextarea/KTextarea.global.vue'
import KMaskTextbox from '../../packages/katlux-toolkit/src/runtime/components/KMaskTextbox/KMaskTextbox.global.vue'
import KCombobox from '../../packages/katlux-toolkit/src/runtime/components/KCombobox/KCombobox.global.vue'
import KCheckbox from '../../packages/katlux-toolkit/src/runtime/components/KCheckbox/KCheckbox.global.vue'
import KRadiobox from '../../packages/katlux-toolkit/src/runtime/components/KRadiobox/KRadiobox.global.vue'
import KDatePicker from '../../packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.global.vue'
import KSlider from '../../packages/katlux-toolkit/src/runtime/components/KSlider/KSlider.global.vue'
import KRangeSlider from '../../packages/katlux-toolkit/src/runtime/components/KRangeSlider/KRangeSlider.global.vue'

// Real helper & layout components used by presets
import KDropdown from '../../packages/katlux-toolkit/src/runtime/components/KDropdown/KDropdown.global.vue'
import KGrid from '../../packages/katlux-toolkit/src/runtime/components/KGrid/KGrid.global.vue'
import KCalendar from '../../packages/katlux-toolkit/src/runtime/components/KCalendar/KCalendar.global.vue'
import KIcon from '../../packages/katlux-toolkit/src/runtime/components/KIcon/KIcon.global.vue'

export {
	KTextbox,
	KTextarea,
	KMaskTextbox,
	KCombobox,
	KCheckbox,
	KRadiobox,
	KDatePicker,
	KSlider,
	KRangeSlider
}

export const integrationGlobalComponents = {
	KTextbox,
	KTextarea,
	KMaskTextbox,
	KCombobox,
	KCheckbox,
	KRadiobox,
	KDatePicker,
	KSlider,
	KRangeSlider,
	KDropdown,
	KGrid,
	KCalendar,
	KIcon
}

export function setupFormIntegrationEnv() {
	clearPresetComponentCache()
	document.body.innerHTML = ''
}

export function teardownFormIntegrationEnv() {
	clearPresetComponentCache()
	document.body.innerHTML = ''
	vi.restoreAllMocks()
}

