<template lang="pug">
dialog.k-modal(ref="dialogRef" @close="closeModal" @cancel="handleCancel" @click="handleBackdropClick" @mousedown="handleMouseDown" role="dialog" aria-modal="true" :aria-label="t('Dialog Window')")
	.modal-portal(:id="modalId")
	KPanel(no-gap flex-content scrollable).modal-container
		template(#header)
			slot(name="header")
		slot(name="content")
		template(#footer)
			slot(name="footer")
</template>

<script lang="ts" setup>
import { ref, watch, onMounted } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'

const { t } = useKatluxI18n()

const props = defineProps<{
	modalId: string
	opened: boolean
	closeOnOutsideClick: boolean
	closeModal: () => void
}>()

const dialogRef = ref<HTMLDialogElement | null>(null)
let isMouseDownOnBackdrop = false

// When your prop changes, trigger the native browser methods to enter/exit the Top Layer
watch(() => props.opened, (isOpen) => {
	if (!dialogRef.value) return
	if (isOpen) {
		if (!dialogRef.value.open) {
			dialogRef.value.showModal()
		}
	} else {
		if (dialogRef.value.open) {
			dialogRef.value.close()
		}
	}
})

// Sync the initial state if the modal was initially rendered as opened
onMounted(() => {
	if (props.opened && dialogRef.value && !dialogRef.value.open) {
		dialogRef.value.showModal()
	}
})

const handleMouseDown = (event: MouseEvent) => {
	isMouseDownOnBackdrop = event.target === dialogRef.value
}

// Native dialogs fire cancel on Escape key; prevent it if non-dismissible
const handleCancel = (event: Event) => {
	if (!props.closeOnOutsideClick) {
		event.preventDefault()
	}
}

// Native dialogs require a script trick to close when clicking the ::backdrop pseudo-element
const handleBackdropClick = (event: MouseEvent) => {
	if (props.closeOnOutsideClick && isMouseDownOnBackdrop && event.target === dialogRef.value) {
		props.closeModal()
	}
	isMouseDownOnBackdrop = false
}
</script>

<style lang="scss" scoped>
.k-modal {
	border: none;
	background: transparent;
	padding: 0;
	/* margin: auto applied natively by browsers for showModal */
	overflow: visible;
	max-width: 95vw;
	max-height: 95vh;
	width: fit-content;
	height: fit-content;
	
	&:not([open]) {
		display: none;
	}

	&[open] {
		display: flex;
		flex-direction: column;
	}
	
	&::backdrop {
		background-color: var(--modal-overlay-bg);
		backdrop-filter: blur(var(--modal-backdrop-blur));
	}

	.modal-portal {
		position: absolute;
		top: 0;
		left: 0;
		z-index: 9999;
		pointer-events: none;
	}

	.modal-container {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-height: 0;
		max-height: 100%;
		width: 100%;
		min-width: 400px;
	}
}
</style>

