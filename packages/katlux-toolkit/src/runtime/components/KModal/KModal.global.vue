<script lang="ts" setup>
import { useKModalLogic, KModalDefaultProps, type KModalProps } from './KModal.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KModalDefault from '../../presets/default/components/KModal/KModal.vue'

const props = defineProps(KModalDefaultProps)

// useId is provided by Nuxt 3.10+ or Vue 3.5+. 
// If not available, we use a random ID as fallback (less safe for hydration but prevents crash).
// @ts-ignore
const useId = (globalThis as any).useId || (() => `k-modal-${Math.random().toString(36).slice(2, 9)}`)
const stableId = useId()
const { modalId, opened, openModal, closeModal } = useKModalLogic(props as KModalProps, stableId)

defineExpose({
	openModal,
	closeModal,
})

const presetComponent = usePresetComponent('KModal', KModalDefault)

const templateProps = computed(() => ({
	modalId: modalId.value,
	opened: opened.value,
	closeOnOutsideClick: props.closeOnOutsideClick,
	closeModal
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
