<template lang="pug">
span.katlux-brand-logo(:class="[`variant-${variant}`, `icon-${iconVariant}`, `size-${size}`]" role="img" :aria-label="ariaLabel || 'Katlux'")
	// Full horizontal lockup (Icon + Wordmark)
	svg.katlux-svg(
		v-if="variant === 'full'"
		viewBox="0 0 142 32"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
	)
		g.logo-icon
			rect.squircle-bg(v-if="iconVariant === 'squircle'" width="32" height="32" rx="7")
			path.stem(
				d="M6 9.5L11 5.5V26.5H6V9.5Z"
				:class="{ 'stem-white': iconVariant === 'squircle', 'stem-adaptive': iconVariant !== 'squircle' }"
			)
			polygon(points="13.5,15.2 20.5,5.5 26.5,5.5 17.5,15.2" fill="#06B6D4")
			polygon(points="13.5,17.2 18,17.2 26.5,26.5 21,26.5" fill="#A3E635")
		g.logo-wordmark(transform="translate(42, 0)")
			path(d="M2 8.5L5.6 6V25H2V8.5Z" fill="currentColor")
			polygon(points="7.5,17.2 13.2,11 17.4,11 11.4,17.2" fill="currentColor")
			polygon(points="7.5,18.8 11.6,18.8 17.8,25 13.6,25" fill="currentColor")
			path(
				fill-rule="evenodd"
				d="M26.8 11C22.8 11 20 13.8 20 18C20 22.2 22.8 25 26.8 25C29 25 30.6 24.1 31.4 22.8V25H35V11H31.4V13.2C30.6 11.9 29 11 26.8 11ZM27.5 14.2C29.7 14.2 31.4 15.8 31.4 18C31.4 20.2 29.7 21.8 27.5 21.8C25.3 21.8 23.6 20.2 23.6 18C23.6 15.8 25.3 14.2 27.5 14.2Z"
				fill="currentColor"
			)
			path(
				d="M40.5 8.5L44.1 6V11H49.2V14.2H44.1V20.4C44.1 21.4 44.7 21.8 45.8 21.8H49.2V25H45C42 25 40.5 23.5 40.5 20.4V14.2H38V11H40.5V8.5Z"
				fill="currentColor"
			)
			path(d="M53 8.5L56.6 6V25H53V8.5Z" fill="#06B6D4")
			path(
				d="M61 11H64.6V19.2C64.6 21 65.8 22 67.8 22C69.8 22 71.4 20.8 71.4 18.8V11H75V25H71.4V22.9C70.4 24.3 68.8 25.2 66.6 25.2C63.1 25.2 61 23 61 19.5V11Z"
				fill="#06B6D4"
			)
			polygon(points="78.5,11 82.6,11 94.5,25 90.4,25" fill="#06B6D4")
			polygon(points="87.2,16.4 90.6,11 94.6,11 89.6,18.4" fill="#06B6D4")
			polygon(points="78.4,25 83.4,17.6 85.8,19.6 82.4,25" fill="#A3E635")

	// Standalone icon only
	svg.katlux-svg(
		v-else-if="variant === 'icon'"
		viewBox="0 0 32 32"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
	)
		rect.squircle-bg(v-if="iconVariant === 'squircle'" width="32" height="32" rx="7")
		path.stem(
			d="M6 9.5L11 5.5V26.5H6V9.5Z"
			:class="{ 'stem-white': iconVariant === 'squircle', 'stem-adaptive': iconVariant !== 'squircle' }"
		)
		polygon(points="13.5,15.2 20.5,5.5 26.5,5.5 17.5,15.2" fill="#06B6D4")
		polygon(points="13.5,17.2 18,17.2 26.5,26.5 21,26.5" fill="#A3E635")

	// Wordmark only
	svg.katlux-svg(
		v-else-if="variant === 'wordmark'"
		viewBox="0 0 100 32"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
	)
		path(d="M2 8.5L5.6 6V25H2V8.5Z" fill="currentColor")
		polygon(points="7.5,17.2 13.2,11 17.4,11 11.4,17.2" fill="currentColor")
		polygon(points="7.5,18.8 11.6,18.8 17.8,25 13.6,25" fill="currentColor")
		path(
			fill-rule="evenodd"
			d="M26.8 11C22.8 11 20 13.8 20 18C20 22.2 22.8 25 26.8 25C29 25 30.6 24.1 31.4 22.8V25H35V11H31.4V13.2C30.6 11.9 29 11 26.8 11ZM27.5 14.2C29.7 14.2 31.4 15.8 31.4 18C31.4 20.2 29.7 21.8 27.5 21.8C25.3 21.8 23.6 20.2 23.6 18C23.6 15.8 25.3 14.2 27.5 14.2Z"
			fill="currentColor"
		)
		path(
			d="M40.5 8.5L44.1 6V11H49.2V14.2H44.1V20.4C44.1 21.4 44.7 21.8 45.8 21.8H49.2V25H45C42 25 40.5 23.5 40.5 20.4V14.2H38V11H40.5V8.5Z"
			fill="currentColor"
		)
		path(d="M53 8.5L56.6 6V25H53V8.5Z" fill="#06B6D4")
		path(
			d="M61 11H64.6V19.2C64.6 21 65.8 22 67.8 22C69.8 22 71.4 20.8 71.4 18.8V11H75V25H71.4V22.9C70.4 24.3 68.8 25.2 66.6 25.2C63.1 25.2 61 23 61 19.5V11Z"
			fill="#06B6D4"
		)
		polygon(points="78.5,11 82.6,11 94.5,25 90.4,25" fill="#06B6D4")
		polygon(points="87.2,16.4 90.6,11 94.6,11 89.6,18.4" fill="#06B6D4")
		polygon(points="78.4,25 83.4,17.6 85.8,19.6 82.4,25" fill="#A3E635")
</template>

<script lang="ts" setup>
interface KatluxLogoProps {
	variant?: 'full' | 'icon' | 'wordmark'
	iconVariant?: 'squircle' | 'standalone'
	size?: 'sm' | 'md' | 'lg' | 'xl' | 'hero'
	ariaLabel?: string
}

withDefaults(defineProps<KatluxLogoProps>(), {
	variant: 'full',
	iconVariant: 'squircle',
	size: 'md',
	ariaLabel: 'Katlux'
})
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
	}

	.squircle-bg {
		fill: var(--katlux-logo-bg, #09090b);
	}

	.stem-white {
		fill: #f8fafc;
	}

	.stem-adaptive {
		fill: currentColor;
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

