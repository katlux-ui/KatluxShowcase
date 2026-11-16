<script lang="ts" setup>
import { useKContextMenuLogic, KContextMenuDefaultProps, type KContextMenuProps, type KContextMenuEmits } from './KContextMenu.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed, watch } from 'vue'
import KContextMenuDefault from '../../presets/default/components/KContextMenu/KContextMenu.vue'

const props = defineProps(KContextMenuDefaultProps)
const emit = defineEmits<KContextMenuEmits>()

const { open, sourceRef, menuRef, menuRect, clickoutside, closeMenu, focusRequestId, onContextMenu, teleportTarget, isInModal, updatePosition } = useKContextMenuLogic(props as KContextMenuProps, emit)

const presetComponent = usePresetComponent('KContextMenu', KContextMenuDefault)

watch(presetComponent, () => {
	if (open.value) {
		updatePosition()
	}
})

const templateProps = computed(() => ({
	open: open.value,
	menuRect: menuRect.value,
	clickoutside,
	closeMenu,
	focusRequestId: focusRequestId.value,
	onContextMenu,
	teleportTarget: teleportTarget.value,
	isInModal: isInModal.value,
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="{ ...templateProps, ...$attrs }" @update:isOpen="emit('update:isOpen', $event)" @registerRef="el => menuRef = el" @registerSourceRef="el => sourceRef = el")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
