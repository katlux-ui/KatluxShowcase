<template lang="pug">
span.katlux-brand-logo(:class="[`variant-${variant}`, `icon-${iconVariant}`, `size-${size}`]" role="img" :aria-label="ariaLabel || 'Katlux'")
	KIcon.katlux-svg(:iconname="logoSvg" :height="svgHeight")
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import fullSvg from '~/assets/icons/katlux-logo-full.svg?raw'
import iconSvg from '~/assets/icons/katlux-logo-icon.svg?raw'
import wordmarkSvg from '~/assets/icons/katlux-logo-wordmark.svg?raw'

interface KatluxLogoProps {
	variant?: 'full' | 'icon' | 'wordmark'
	iconVariant?: 'squircle' | 'standalone'
	size?: 'sm' | 'md' | 'lg' | 'xl' | 'hero'
	ariaLabel?: string
}

const props = withDefaults(defineProps<KatluxLogoProps>(), {
	variant: 'full',
	iconVariant: 'squircle',
	size: 'md',
	ariaLabel: 'Katlux'
})

const SVG_MAP = {
	full: fullSvg,
	icon: iconSvg,
	wordmark: wordmarkSvg
} as const

const SIZE_HEIGHT_MAP = {
	sm: 20,
	md: 28,
	lg: 36,
	xl: 48,
	hero: 68
} as const

const logoSvg = computed(() => SVG_MAP[props.variant])
const svgHeight = computed(() => SIZE_HEIGHT_MAP[props.size])
</script>

<style lang="scss" scoped>
.katlux-brand-logo {
	display: inline-flex;
	align-items: center;
	line-height: 1;
	user-select: none;
	flex-shrink: 0;
	transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease;

	.katlux-svg {
		height: 100%;
		width: auto;
		display: block;

		:deep(svg) {
			height: 100%;
			width: auto;
			display: block;
		}
	}

	&.icon-squircle {
		:deep(.squircle-bg) {
			fill: var(--katlux-logo-bg, #09090b);
		}

		:deep(.stem) {
			fill: #f8fafc;
		}
	}

	&.icon-standalone {
		:deep(.squircle-bg) {
			display: none;
		}

		:deep(.stem) {
			fill: currentColor;
		}
	}

	&.size-sm {
		height: 20px;
	}

	&.size-md {
		height: 28px;
	}

	&.size-lg {
		height: 36px;
	}

	&.size-xl {
		height: 48px;
	}

	&.size-hero {
		height: 68px;
	}

	&:hover {
		transform: scale(1.02);
	}
}
</style>

