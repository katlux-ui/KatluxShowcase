<template lang="pug">
NuxtLink.UIButton(v-if="href" :to="href" @click.prevent="onClick" :class="[type, size, { disabled: disabled }]")
	span
		slot
	span.loading(v-if="loading")
button.UIButton(v-else @click="onClick" :class="[type, size]" :disabled="disabled")
	span
		slot
	span.loading(v-if="loading")
</template>
<script lang="ts" setup>
	const props = defineProps({
		type: {
			type: String as PropType<
				| 'default'
				| 'primary'
				| 'danger'
				| 'success'
				| 'warning'
				| 'info'
				| 'light'
				| 'dark'
			>,
			default: 'default',
		},
		size: {
			type: String as PropType<'large' | 'medium' | 'small'>,
			default: 'medium',
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		loading: {
			type: Boolean,
			default: false,
		},
		href: {
			type: String,
			default: undefined,
		},
	})

	const emit = defineEmits(['click'])

	function onClick() {
		if (props.disabled) return
		emit('click')
	}
</script>
<style lang="scss">
	.UIButton {
		border-radius: $button-border-radius;

		font-weight: 400;
		cursor: pointer;
		transition: all 0.3s ease;
		border: 1px solid;

		display: flex;
		gap: 10px;
		align-items: center;
		text-decoration: none;

		&:disabled {
			opacity: 0.5;
			cursor: not-allowed;
			pointer-events: none;
		}

		&.default {
			background-color: $neutral-900;
			border-color: $neutral-900;
			color: $font-color-light;
			.loading {
				@include loading-animation($size: 10px, $color: light);
			}
		}
		&.primary {
			background-color: $button-bg-primary;
			border-color: $button-bg-primary;
			color: $button-text-primary;
			.loading {
				@include loading-animation($size: 10px, $color: light);
			}
		}
		&.danger {
			background-color: $button-bg-error;
			border-color: $button-bg-error;
			color: $button-text-error;
			.loading {
				@include loading-animation($size: 10px, $color: light);
			}
		}
		&.success {
			background-color: $button-bg-success;
			border-color: $button-bg-success;
			color: $button-text-success;
			.loading {
				@include loading-animation($size: 10px, $color: light);
			}
		}
		&.warning {
			background-color: $button-bg-warning;
			border-color: $button-bg-warning;
			color: $button-text-warning;
			.loading {
				@include loading-animation($size: 10px, $color: dark);
			}
		}
		&.info {
			background-color: $info-color;
			border-color: $info-color;
			color: $font-color-light;
			.loading {
				@include loading-animation($size: 10px, $color: light);
			}
		}
		&.light {
			background-color: $neutral-50;
			border-color: $neutral-900;
			color: $neutral-900;
			.loading {
				@include loading-animation($size: 10px, $color: dark);
			}
		}
		&.dark {
			background-color: $neutral-900;
			border-color: $neutral-900;
			color: $font-color-light;
			.loading {
				@include loading-animation($size: 10px, $color: light);
			}
		}
		&:hover {
			&.default {
				background-color: $neutral-700;
				border-color: $neutral-700;
				color: $font-color-light;
			}
			&.primary {
				background-color: $button-hover-bg-primary;
				border-color: $button-hover-bg-primary;
				color: $button-hover-text-primary;
			}
			&.danger {
				background-color: $button-hover-bg-error;
				border-color: $button-hover-bg-error;
				color: $button-hover-text-error;
			}
			&.success {
				background-color: $button-hover-bg-success;
				border-color: $button-hover-bg-success;
				color: $button-hover-text-success;
			}
			&.warning {
				background-color: $button-hover-bg-warning;
				border-color: $button-hover-bg-warning;
				color: $button-hover-text-warning;
			}
			&.info {
				background-color: $button-hover-bg-info;
				border-color: $button-hover-bg-info;
				color: $button-hover-text-info;
			}
			&.light {
				background-color: $button-hover-bg-light;
				border-color: $neutral-900;
				color: $button-hover-text-light;
			}
			&.dark {
				background-color: $button-hover-bg-dark;
				border-color: $button-hover-bg-dark;
				color: $button-hover-text-dark;
			}
		}

		&.large {
			font-size: $button-font-size-lg;
			padding: 15px 30px;
		}
		&.medium {
			font-size: $button-font-size-md;
			padding: 10px 20px;
		}
		&.small {
			font-size: $button-font-size-md;
			padding: 5px 10px;
		}
	}
</style>
