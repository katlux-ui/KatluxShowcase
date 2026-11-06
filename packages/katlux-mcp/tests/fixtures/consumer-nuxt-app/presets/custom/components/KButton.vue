<template>
  <button
    :class="[
      'custom-preset-k-button',
      `size-${props.size}`,
      `variant-${props.type}`,
      props.buttonClasses,
      {
        'is-disabled': props.isDisabled,
        'is-loading': props.isLoading,
        'is-block': props.block
      }
    ]"
    :disabled="props.isDisabled || props.isLoading"
    :data-preset="'custom'"
    @click="handleClick"
  >
    <span v-if="props.isLoading" class="spinner-icon">...</span>
    <span v-if="$slots.iconLeft" class="icon-left">
      <slot name="iconLeft" />
    </span>
    <span class="button-label">
      <slot />
    </span>
    <span v-if="$slots.iconRight" class="icon-right">
      <slot name="iconRight" />
    </span>
  </button>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    isLink?: boolean
    isDisabled?: boolean
    isLoading?: boolean
    block?: boolean
    size?: 'small' | 'medium' | 'large'
    type?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline'
    buttonClasses?: string
  }>(),
  {
    isLink: false,
    isDisabled: false,
    isLoading: false,
    block: false,
    size: 'medium',
    type: 'primary',
    buttonClasses: ''
  }
)

const emit = defineEmits<{
  (e: 'click', event: MouseEvent): void
}>()

function handleClick(event: MouseEvent) {
  if (props.isDisabled || props.isLoading) return
  emit('click', event)
}
</script>

<style scoped lang="scss">
.custom-preset-k-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  background: var(--k-button-bg, #4f46e5);
  color: var(--k-button-color, #ffffff);
  border-radius: var(--k-button-radius, 8px);
  padding: var(--k-button-padding-y, 0.625rem) var(--k-button-padding-x, 1.25rem);
  font-weight: var(--k-button-font-weight, 600);
  font-family: var(--k-button-font-family, inherit);
  font-size: var(--k-button-font-size, 0.875rem);
  box-shadow: var(--k-button-shadow, none);
  border: var(--k-button-border-width, 1px) solid var(--k-button-border-color, transparent);
  cursor: pointer;
  transition: var(--k-button-transition, all 0.2s ease-in-out);

  &:hover:not(:disabled) {
    background: var(--k-button-bg-hover, #4338ca);
  }

  &:active:not(:disabled) {
    background: var(--k-button-bg-active, #3730a3);
  }

  &.is-disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  &.is-block {
    width: 100%;
  }

  &.variant-secondary {
    background: #f3f4f6;
    color: #1f2937;
  }

  &.variant-danger {
    background: #ef4444;
    color: #ffffff;
  }

  &.variant-outline {
    background: transparent;
    border-color: var(--k-button-bg, #4f46e5);
    color: var(--k-button-bg, #4f46e5);
  }
}
</style>
