<template lang="pug">
.KRadiobox-wrapper
	label.KRadiobox(
		role="radio"
		:aria-checked="model === value"
		:aria-disabled="disabled"
		tabindex="0"
		@keydown.space.prevent="model = value"
		@click="!disabled && (model = value)"
	)
		input(type="radio" v-model="model" :disabled="disabled" :value="value" tabindex="-1")
		.icon-container(:class="validation ? `is-${validation}` : ''")
			KIcon.icon(iconname="check")
		span(v-if="$slots.label || $slots.default || label")
			slot(name="label")
				slot
					| {{ label }}
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
defineProps<{
	model: any
	label?: string
	value?: string
	disabled?: boolean
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
}>()

const model = defineModel()
</script>

<style lang="scss" scoped>
.KRadiobox {
	display: flex;
	gap: 5px;
	cursor: pointer;
	input {
		position: absolute;
		opacity: 0;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
	}
	.icon-container {
		border: var(--input-border);
		width: var(--box-padding);
		height: var(--box-padding);
		text-align: center;
		line-height: var(--box-padding);
		border-radius: var(--checkbox-border-radius, var(--input-border-radius));
		background-color: var(--checkbox-bg);
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.icon {
		display: none;
	}
	:checked + .icon-container > .icon {
		display: block;
	}
}
</style>
