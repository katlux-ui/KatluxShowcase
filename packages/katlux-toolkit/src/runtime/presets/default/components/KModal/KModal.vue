<template lang="pug">
dialog.k-dialog(ref="dialogRef" @close="closeModal" @click="handleBackdropClick")
	.modal-portal(:id="modalId" style="position: absolute; top: 0; left: 0; z-index: 2000;")
	KPanel(no-gap flex-content scrollable).modal-container
		template(#header)
			slot(name="header")
		slot(name="content")
		template(#footer)
			slot(name="footer")
</template>

<script lang="ts" setup>
import { ref, watch, onMounted } from 'vue'

const props = defineProps<{
	modalId: string
	opened: boolean
	closeModal: () => void
}>()

const dialogRef = ref<HTMLDialogElement | null>(null)

// When your prop changes, trigger the native browser methods to enter/exit the Top Layer
watch(() => props.opened, (isOpen) => {
	if (!dialogRef.value) return
	if (isOpen) {
		dialogRef.value.showModal()
	} else {
		dialogRef.value.close()
	}
})

// Sync the initial state if the modal was initially rendered as opened
onMounted(() => {
	if (props.opened && dialogRef.value) {
		dialogRef.value.showModal()
	}
})

// Native dialogs require a script trick to close when clicking the ::backdrop pseudo-element
const handleBackdropClick = (event: MouseEvent) => {
	if (event.target === dialogRef.value) {
		props.closeModal()
	}
}
</script>

<style lang="scss" scoped>
.k-dialog {
	border: none;
	background: transparent;
	padding: 0;
	/* margin: auto applied natively by browsers for showModal */
	overflow: visible;
	max-width: 100vw;
	max-height: 100vh;
	
	&::backdrop {
		background-color: var(--modal-overlay-bg);
		backdrop-filter: blur(var(--modal-backdrop-blur));
	}

	.modal-container {
		max-height: 600px;
		height: 80vh;
		max-width: 700px;
		min-width: 500px;
	}
}
</style>

