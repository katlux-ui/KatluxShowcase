<template lang="pug">
.KCheckbox-wrapper
	label.KCheckbox(
		role="checkbox"
		:aria-label="$attrs['aria-label'] || label || t('Toggle selection')"
		:aria-checked="props.indeterminate ? 'mixed' : isChecked"
		:aria-disabled="isDisabled"
		tabindex="0"
		@keydown.space.prevent="handleSpaceKey"
		@blur="emit('blur', $event)"
	)
		input(ref="inputRef" type="checkbox" :checked="isChecked" :indeterminate.prop="props.indeterminate" :disabled="isDisabled" tabindex="-1" aria-hidden="true" @change="toggleCheckbox")
		.icon-container(:class="[validation ? `is-${validation}` : '', { 'is-indeterminate': props.indeterminate }]")
			KIcon.icon(:iconname="props.indeterminate ? 'minus' : 'check'")
		span
			slot(name="label")
				slot
					| {{ label }}
	span.validation-text(v-if="validation && ['success', 'warning', 'error'].includes(validation) && validationText" :class="`is-${validation}`") {{ validationText }}
</template>

<script lang="ts" setup>
import { ref, computed, watch, getCurrentInstance } from 'vue'
const instance = getCurrentInstance()
const t = (key: string) => {
	const gp = instance?.appContext.config.globalProperties as { $t?: (key: string) => string } | undefined
	return gp?.$t ? gp.$t(key) : key
}

// Default template for KCheckbox
const props = defineProps<{
	model?: unknown
	modelValue?: unknown
	checkboxValue?: unknown
	isDisabled?: boolean
	label?: string
	validation?: 'success' | 'warning' | 'error' | null
	validationText?: string
	idKey?: string
	indeterminate?: boolean
}>()

const emit = defineEmits<{
	(e: 'update:model' | 'update:modelValue', value: unknown): void
	(e: 'update:indeterminate', value: boolean): void
	(e: 'blur', event: FocusEvent): void
}>()

const internalModel = computed({
	get: () => (props.modelValue !== undefined ? props.modelValue : props.model),
	set: (value) => {
		emit('update:model', value)
		emit('update:modelValue', value)
	}
})

const inputRef = ref<HTMLInputElement | null>(null)
watch(() => props.indeterminate, (val) => {
	if (inputRef.value) {
		inputRef.value.indeterminate = !!val
	}
}, { immediate: true, flush: 'post' })

const getId = (item: unknown): unknown => {
	if (item && typeof item === 'object') {
		const record = item as Record<string, unknown>
		const key = props.idKey
		if (key && record[key] !== undefined && record[key] !== null) {
			return record[key]
		}
		return record.id ?? record._id ?? item
	}
	return item
}

const findItemIndex = (arr: unknown[], target: unknown): number => {
	const targetId = getId(target)
	return arr.findIndex(item => {
		if (item === target) return true
		if (targetId !== undefined && targetId !== null) {
			const itemId = getId(item)
			if (itemId !== undefined && itemId !== null && itemId === targetId) {
				return true
			}
		}
		return false
	})
}

// Correctly compute checked state for both boolean and array models
const isChecked = computed(() => {
	if (Array.isArray(internalModel.value)) {
		return findItemIndex(internalModel.value, props.checkboxValue) !== -1
	}
	return !!internalModel.value
})

function toggleCheckbox() {
	if (props.isDisabled) return
	if (props.indeterminate) {
		emit('update:indeterminate', false)
	}
	if (Array.isArray(internalModel.value)) {
		const val = props.checkboxValue
		const arr = [...internalModel.value]
		const idx = findItemIndex(arr, val)
		if (idx === -1) {
			arr.push(val)
		} else {
			arr.splice(idx, 1)
		}
		internalModel.value = arr
	} else {
		if (props.indeterminate) {
			internalModel.value = true
		} else {
			internalModel.value = !internalModel.value
		}
	}
}

// Handle Space key correctly for both boolean and array models
function handleSpaceKey() {
	toggleCheckbox()
}
</script>

<style lang="scss" scoped>
.KCheckbox {
	display: flex;
	gap: 5px;
	cursor: pointer;
	
	input {
		display: none;
	}
	
	.icon-container {
		border: var(--input-border);
		width: var(--box-padding);
		height: var(--box-padding);
		text-align: center;
		line-height: var(--box-padding);
		border-radius: var(--input-border-radius);
		background-color: var(--checkbox-bg);
		display: flex;
		align-items: center;
		justify-content: center;
	}
	
	.icon {
		display: none;
	}
	
	:checked + .icon-container > .icon,
	:indeterminate + .icon-container > .icon,
	.icon-container.is-indeterminate > .icon {
		display: block;
	}
}
</style>
