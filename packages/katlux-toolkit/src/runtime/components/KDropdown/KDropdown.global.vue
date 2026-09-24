<script lang="ts" setup>
import { useKDropdownLogic, KDropdownDefaultProps, type KDropdownProps, type KDropdownEmits } from './KDropdown.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, watch } from 'vue'
import KDropdownDefault from '../../presets/default/components/KDropdown/KDropdown.vue'

const props = defineProps(KDropdownDefaultProps)
const emit = defineEmits<KDropdownEmits>()

const { open, dropdownRect, clickoutside, teleportTarget, isInModal, updatePosition } = useKDropdownLogic(props as KDropdownProps, emit)

const presetComponent = usePresetComponent('KDropdown', KDropdownDefault)

watch(presetComponent, () => {
	if (open.value) {
		updatePosition()
	}
})

const templateProps = computed(() => ({
	open: open.value,
	fullWidth: props.fullWidth,
	anchorEl: props.anchorEl,
	dropdownRect: dropdownRect.value,
	clickoutside,
	teleportTarget: teleportTarget.value,
	isInModal: isInModal.value,
	align: props.align,
	direction: props.direction,
	updatePosition
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="{ ...templateProps, ...$attrs }" @update:isOpen="emit('update:isOpen', $event)")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
