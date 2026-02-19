<template lang="pug">
.UILoader(:class="loaderClasses")
	.UILoader__spinner
</template>

<script lang="ts" setup>
defineProps<{
	loading: boolean
	overlay?: boolean
	size?: 'small' | 'medium' | 'large'
	loaderClasses?: any
}>()
</script>

<style lang="scss" scoped>
.UILoader {
	display: none;
	
	&.is-loading {
		display: flex;
		justify-content: center;
		align-items: center;
	}

	&.is-overlay {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		background-color: rgba(255, 255, 255, 0.7);
		z-index: 10;
	}

	&__spinner {
		border: 3px solid var(--border-color-light);
		border-top-color: var(--primary-500);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	&.is-small .UILoader__spinner {
		width: var(--gap-md);
		height: var(--gap-md);
		border-width: 2px;
	}

	&.is-medium .UILoader__spinner {
		width: var(--gap-lg);
		height: var(--gap-lg);
		border-width: 3px;
	}

	&.is-large .UILoader__spinner {
		width: var(--gap-xl);
		height: var(--gap-xl);
		border-width: 4px;
	}
}

@keyframes spin {
	to {
		transform: rotate(360deg);
	}
}
</style>
