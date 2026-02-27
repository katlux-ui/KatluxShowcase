<script lang="ts" setup>
import { useUIModalLogic, KModalDefaultProps, type KModalProps } from './KModal.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KModalDefault from '@katlux/toolkit/presets/default/components/KModal/KModal.vue'

const props = defineProps(KModalDefaultProps)

const { opened, openModal, closeModal } = useUIModalLogic(props as KModalProps)

defineExpose({
	openModal,
	closeModal,
})

const presetComponent = usePresetComponent('KModal', KModalDefault)

const templateProps = computed(() => ({
	opened: opened.value,
	closeModal
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
