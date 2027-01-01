<template lang="pug">
KModal.preset-stack-modal(
	:modelValue="modelValue"
	@update:modelValue="onVisibilityChange"
	closeOnOutsideClick
)
	template(#header)
		.preset-modal-header
			span.preset-modal-title {{ title }}
			button.preset-modal-close(
				type="button"
				:aria-label="closeLabel"
				@click="closeModal"
			) ×

	template(#content)
		.preset-stack-body
			.preset-section.available-section
				h4.section-heading Available Presets
				.preset-list
					.preset-item(
						v-for="preset in selectablePresets"
						:key="preset.value"
						:class="{ 'is-active': draftStack.includes(preset.value) }"
					)
						span.preset-item-label {{ preset.name }}
						KButton(
							size="small"
							:type="draftStack.includes(preset.value) ? 'default' : 'primary'"
							:disabled="draftStack.includes(preset.value)"
							:aria-label="`Add ${preset.name} preset`"
							@click="addPreset(preset.value)"
						) {{ draftStack.includes(preset.value) ? 'Added' : 'Add' }}

			.preset-section.active-section
				h4.section-heading Active Stack (Top Overrides Bottom)
				.stack-list
					.stack-item(
						v-for="(presetId, index) in draftStack"
						:key="presetId"
					)
						span.stack-order {{ index + 1 }}
						span.stack-label {{ getPresetLabel(presetId) }}
						.stack-actions
							button.stack-action-btn(
								type="button"
								:disabled="index === 0"
								:aria-label="`Move ${getPresetLabel(presetId)} up`"
								@click="moveUp(index)"
							) ↑
							button.stack-action-btn(
								type="button"
								:disabled="index === draftStack.length - 1"
								:aria-label="`Move ${getPresetLabel(presetId)} down`"
								@click="moveDown(index)"
							) ↓
							button.stack-action-btn.remove-btn(
								type="button"
								:aria-label="`Remove ${getPresetLabel(presetId)}`"
								@click="removePreset(index)"
							) ×
					.stack-item.is-fallback
						span.stack-order.fallback-order {{ draftStack.length + 1 }}
						span.stack-label {{ getPresetLabel(defaultPreset) }}
						span.fallback-badge Fallback
				.cascade-preview
					span.preview-label Cascade order:
					code.preview-value {{ previewOrder }}

	template(#footer)
		.preset-modal-footer
			KButton(type="default" size="small" @click="resetStack") Reset
			.footer-right-actions
				KButton(type="default" size="small" @click="closeModal") Cancel
				KButton(type="primary" size="small" @click="applyStack") Apply Stack
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'

export interface IPresetItem {
	name: string
	value: string
}

const props = withDefaults(defineProps<{
	modelValue: boolean
	availablePresets: IPresetItem[]
	activeStack: string[]
	defaultPreset?: string
	title?: string
	closeLabel?: string
}>(), {
	defaultPreset: 'default',
	title: 'Preset Stack',
	closeLabel: 'Close preset stack selector'
})

const emit = defineEmits<{
	(e: 'update:modelValue', value: boolean): void
	(e: 'apply', stack: string[]): void
}>()

const sanitizeOverrides = (stack: string[]): string[] => {
	return stack.filter((id) => typeof id === 'string' && id.trim().length > 0 && id !== props.defaultPreset)
}

const selectablePresets = computed(() => {
	return props.availablePresets.filter((p) => p.value !== props.defaultPreset)
})

const draftStack = ref<string[]>(sanitizeOverrides(props.activeStack))

const previewOrder = computed(() => {
	return [...draftStack.value, props.defaultPreset].join(' → ')
})

const syncDraft = () => {
	draftStack.value = sanitizeOverrides(props.activeStack)
}

watch(() => props.modelValue, (isOpen) => {
	if (isOpen) {
		syncDraft()
	}
})

watch(() => props.activeStack, () => {
	if (props.modelValue) {
		syncDraft()
	}
})

const getPresetLabel = (id: string): string => {
	const found = props.availablePresets.find((p) => p.value === id)
	if (found) return found.name
	return id.charAt(0).toUpperCase() + id.slice(1)
}

const addPreset = (presetId: string) => {
	if (presetId === props.defaultPreset) return
	if (!draftStack.value.includes(presetId)) {
		draftStack.value = [...draftStack.value, presetId]
	}
}

const removePreset = (index: number) => {
	draftStack.value = draftStack.value.filter((_, i) => i !== index)
}

const moveUp = (index: number) => {
	if (index <= 0) return
	const next = [...draftStack.value]
	;[next[index - 1], next[index]] = [next[index], next[index - 1]]
	draftStack.value = next
}

const moveDown = (index: number) => {
	if (index >= draftStack.value.length - 1) return
	const next = [...draftStack.value]
	;[next[index], next[index + 1]] = [next[index + 1], next[index]]
	draftStack.value = next
}

const resetStack = () => {
	draftStack.value = []
}

const onVisibilityChange = (val: boolean) => {
	emit('update:modelValue', val)
}

const closeModal = () => {
	emit('update:modelValue', false)
}

const applyStack = () => {
	emit('apply', [...draftStack.value])
	emit('update:modelValue', false)
}
</script>

<style lang="scss" scoped>
.preset-modal-header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	width: 100%;
	gap: 12px;

	.preset-modal-title {
		font-weight: 600;
		font-size: 1rem;
		color: var(--font-color-heading);
	}

	.preset-modal-close {
		background: transparent;
		border: none;
		color: var(--font-color-primary);
		font-size: 1.25rem;
		line-height: 1;
		cursor: pointer;
		padding: 4px 8px;
		border-radius: 4px;

		&:hover {
			background-color: var(--border-color-light);
		}
	}
}

.preset-stack-body {
	display: grid;
	grid-template-columns: 1fr 1fr;
	gap: 16px;
	min-width: min(560px, 85vw);

	@media (max-width: 640px) {
		grid-template-columns: 1fr;
		min-width: 0;
	}
}

.preset-section {
	display: flex;
	flex-direction: column;
	gap: 8px;

	.section-heading {
		margin: 0;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--font-color-heading);
	}
}

.preset-list,
.stack-list {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.preset-item,
.stack-item {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	padding: 8px 10px;
	border: 1px solid var(--border-color-light);
	border-radius: 6px;
	background: var(--layout-surface-bg, transparent);
}

.preset-item.is-active {
	border-color: var(--primary-500, var(--border-color-medium));
}

.preset-item-label,
.stack-label {
	font-size: 0.9rem;
	color: var(--font-color-primary);
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.stack-order {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 22px;
	height: 22px;
	border-radius: 50%;
	background: var(--border-color-light);
	color: var(--font-color-heading);
	font-size: 0.75rem;
	font-weight: 600;
	flex-shrink: 0;
}

.stack-item.is-fallback {
	border-style: dashed;
	opacity: 0.85;
}

.fallback-badge {
	font-size: 0.72rem;
	font-weight: 600;
	padding: 2px 6px;
	border-radius: 4px;
	background: var(--border-color-light);
	color: var(--font-color-primary);
	flex-shrink: 0;
}

.stack-actions {
	display: flex;
	align-items: center;
	gap: 4px;
	flex-shrink: 0;
}

.stack-action-btn {
	background: transparent;
	border: 1px solid var(--border-color-light);
	border-radius: 4px;
	color: var(--font-color-primary);
	cursor: pointer;
	width: 26px;
	height: 26px;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	font-size: 0.85rem;

	&:hover:not(:disabled) {
		background: var(--border-color-light);
	}

	&:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
}

.cascade-preview {
	margin-top: 6px;
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: 6px;
	font-size: 0.8rem;
	color: var(--font-color-primary);

	.preview-value {
		padding: 2px 6px;
		border-radius: 4px;
		background: var(--border-color-light);
		color: var(--font-color-heading);
	}
}

.preset-modal-footer {
	display: flex;
	align-items: center;
	justify-content: space-between;
	width: 100%;
	gap: 8px;

	.footer-right-actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}
}
</style>
