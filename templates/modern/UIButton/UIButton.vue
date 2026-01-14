<template lang="pug">
NuxtLink.UIButton.modern-button(v-if="isLink" :to="href" @click.prevent="onClick" :class="buttonClasses")
	.button-content
		.button-icon(v-if="$slots.icon")
			slot(name="icon")
		.button-text
			slot
		.button-loader(v-if="loading")
			.spinner
button.UIButton.modern-button(v-else @click="onClick" :class="buttonClasses" :disabled="isDisabled")
	.button-content
		.button-icon(v-if="$slots.icon")
			slot(name="icon")
		.button-text
			slot
		.button-loader(v-if="loading")
			.spinner
</template>

<script lang="ts" setup>
// Modern template for UIButton
defineProps<{
	isLink: boolean
	isDisabled: boolean
	buttonClasses: any
	onClick: () => void
	href?: string
	loading?: boolean
}>()
</script>

<style lang="scss" scoped>
.UIButton.modern-button {
	border-radius: 12px;
	font-weight: 600;
	cursor: pointer;
	transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
	border: 2px solid transparent;
	position: relative;
	overflow: hidden;
	text-decoration: none;
	box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);

	.button-content {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		position: relative;
		z-index: 1;
	}

	.button-icon {
		display: flex;
		align-items: center;
		font-size: 1.2em;
	}

	.button-text {
		display: flex;
		align-items: center;
	}

	.button-loader {
		position: absolute;
		right: 12px;
		top: 50%;
		transform: translateY(-50%);

		.spinner {
			width: 16px;
			height: 16px;
			border: 2px solid rgba(255, 255, 255, 0.3);
			border-top-color: white;
			border-radius: 50%;
			animation: spin 0.6s linear infinite;
		}
	}

	&::before {
		content: '';
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background: linear-gradient(135deg, rgba(255, 255, 255, 0.1) 0%, rgba(255, 255, 255, 0) 100%);
		opacity: 0;
		transition: opacity 0.3s ease;
	}

	&:hover::before {
		opacity: 1;
	}

	&:disabled {
		opacity: 0.6;
		cursor: not-allowed;
		pointer-events: none;
		box-shadow: none;
	}

	// Color variants with modern gradients
	&.default {
		background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
		color: white;

		&:hover {
			transform: translateY(-2px);
			box-shadow: 0 10px 15px -3px rgba(102, 126, 234, 0.4), 0 4px 6px -2px rgba(102, 126, 234, 0.2);
		}
	}

	&.primary {
		background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
		color: white;

		&:hover {
			transform: translateY(-2px);
			box-shadow: 0 10px 15px -3px rgba(102, 126, 234, 0.4), 0 4px 6px -2px rgba(102, 126, 234, 0.2);
		}
	}

	&.danger {
		background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
		color: white;

		&:hover {
			transform: translateY(-2px);
			box-shadow: 0 10px 15px -3px rgba(245, 87, 108, 0.4), 0 4px 6px -2px rgba(245, 87, 108, 0.2);
		}
	}

	&.success {
		background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);
		color: white;

		&:hover {
			transform: translateY(-2px);
			box-shadow: 0 10px 15px -3px rgba(79, 172, 254, 0.4), 0 4px 6px -2px rgba(79, 172, 254, 0.2);
		}
	}

	&.warning {
		background: linear-gradient(135deg, #fa709a 0%, #fee140 100%);
		color: #333;

		&:hover {
			transform: translateY(-2px);
			box-shadow: 0 10px 15px -3px rgba(254, 225, 64, 0.4), 0 4px 6px -2px rgba(254, 225, 64, 0.2);
		}

		.spinner {
			border-color: rgba(51, 51, 51, 0.3);
			border-top-color: #333;
		}
	}

	&.info {
		background: linear-gradient(135deg, #30cfd0 0%, #330867 100%);
		color: white;

		&:hover {
			transform: translateY(-2px);
			box-shadow: 0 10px 15px -3px rgba(48, 207, 208, 0.4), 0 4px 6px -2px rgba(48, 207, 208, 0.2);
		}
	}

	&.light {
		background: linear-gradient(135deg, #fdfbfb 0%, #ebedee 100%);
		color: #333;
		border-color: #e2e8f0;

		&:hover {
			transform: translateY(-2px);
			box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05);
		}

		.spinner {
			border-color: rgba(51, 51, 51, 0.3);
			border-top-color: #333;
		}
	}

	&.dark {
		background: linear-gradient(135deg, #434343 0%, #000000 100%);
		color: white;

		&:hover {
			transform: translateY(-2px);
			box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.5), 0 4px 6px -2px rgba(0, 0, 0, 0.3);
		}
	}

	// Size variants
	&.large {
		font-size: 18px;
		padding: 16px 32px;
		border-radius: 14px;

		.button-icon {
			font-size: 1.3em;
		}
	}

	&.medium {
		font-size: 16px;
		padding: 12px 24px;
		border-radius: 12px;
	}

	&.small {
		font-size: 14px;
		padding: 8px 16px;
		border-radius: 10px;

		.button-icon {
			font-size: 1.1em;
		}

		.spinner {
			width: 12px;
			height: 12px;
		}
	}

	&:active {
		transform: translateY(0);
	}
}

@keyframes spin {
	to {
		transform: rotate(360deg);
	}
}
</style>
