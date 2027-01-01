<template lang="pug">
dialog.os-modal(
	ref="dialogRef"
	@close="closeModal"
	@cancel="handleCancel"
	@click="handleBackdropClick"
	@mousedown="handleMouseDown"
	role="dialog"
	aria-modal="true"
	:aria-label="t('Dialog Window')"
)
	.modal-portal(:id="modalId")
	.os-modal__window
		.os-modal__titlebar
			.os-modal__title
				slot(name="header")
			button.os-modal__close-btn(
				type="button"
				@click="closeModal"
				:aria-label="t('Close')"
			) ×
		.os-modal__body
			slot(name="content")
		.os-modal__footer(v-if="$slots.footer")
			slot(name="footer")
</template>

<script lang="ts" setup>
import { ref, watch, onMounted } from 'vue'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import type { OldSchoolKModalProps } from '../../../../types'

const { t } = useKatluxI18n()

const props = defineProps<OldSchoolKModalProps>()

const dialogRef = ref<HTMLDialogElement | null>(null)
let isMouseDownOnBackdrop = false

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

onMounted(() => {
	if (props.opened && dialogRef.value && !dialogRef.value.open) {
		dialogRef.value.showModal()
	}
})

const handleMouseDown = (event: MouseEvent) => {
	isMouseDownOnBackdrop = event.target === dialogRef.value
}

const handleCancel = (event: Event) => {
	if (!props.closeOnOutsideClick) {
		event.preventDefault()
	}
}

const handleBackdropClick = (event: MouseEvent) => {
	if (props.closeOnOutsideClick && isMouseDownOnBackdrop && event.target === dialogRef.value) {
		props.closeModal()
	}
	isMouseDownOnBackdrop = false
}
</script>

<style lang="scss" scoped>
.os-modal {
	border: none;
	background: transparent;
	padding: 0;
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
	}
}

.modal-portal {
	position: absolute;
	top: 0;
	left: 0;
	z-index: 9999;
	pointer-events: none;
}

.os-modal__window {
	display: flex;
	flex-direction: column;
	min-width: 400px;
	max-height: 90vh;
	padding: 3px;
	background: var(--panel-bg-default);
	border-style: var(--panel-border-style);
	border-width: var(--panel-border-width);
	border-color: var(--panel-border-color);
	box-shadow: var(--button-shadow), var(--shadow-lg);
	box-sizing: border-box;
}

.os-modal__titlebar {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--gap-sm);
	padding: 4px 6px;
	background: var(--panel-header-bg);
	color: var(--panel-header-color);
	font-family: var(--font-family);
	font-size: var(--font-size-md);
	font-weight: var(--font-weight-bold);
	user-select: none;
}

.os-modal__title {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.os-modal__close-btn {
	appearance: none;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 22px;
	height: 20px;
	padding: 0;
	background: var(--button-bg-default);
	color: var(--button-text-default);
	font-family: var(--font-family);
	font-size: var(--font-size-md);
	font-weight: var(--font-weight-bold);
	line-height: 1;
	border-style: var(--button-border-style);
	border-width: var(--button-border-width);
	border-color: var(--button-border-color);
	box-shadow: var(--button-shadow);
	cursor: pointer;
	flex-shrink: 0;

	&:active {
		border-color: var(--button-active-border-color);
		box-shadow: var(--button-active-shadow);
		transform: var(--button-active-transform);
	}

	&:focus-visible {
		outline: var(--button-focus-outline);
		outline-offset: var(--button-focus-outline-offset);
	}
}

.os-modal__body {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
	padding: var(--gap-md);
	color: var(--font-color-primary);
}

.os-modal__footer {
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: var(--gap-sm);
	padding: var(--gap-sm) var(--gap-md);
	border-top: 1px solid var(--border-color-medium);
	box-shadow: inset 0 1px 0 var(--border-color-light);
}
</style>
