<script lang="ts" setup>
import { useId } from '#app'
import { useKModalLogic, KModalDefaultProps, type KModalProps } from './KModal.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KModalDefault from '../../presets/default/components/KModal/KModal.vue'

const props = defineProps(KModalDefaultProps)
const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void
}>()

const generatedId = useId()
const stableId = `k-modal-${generatedId}`
const { modalId, opened, openModal, closeModal } = useKModalLogic(
	props as KModalProps,
	stableId,
	(e, val) => emit(e, val)
)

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
