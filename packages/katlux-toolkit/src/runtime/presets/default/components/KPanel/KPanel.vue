<template lang="pug">
.KPanel(:class="[`type-${type}`]")
	KGrid(direction="column" align="strech" :no-gap="noGap" wrap="nowrap").full-height
		.KPanel--header(v-if="$slots.header || title")
			slot(name="header") {{ title }}
		.KPanel--content(:class="{'flex-content': flexContent, 'scrollable': scrollable}")
			slot
		.KPanel--footer(v-if="$slots.footer")
			slot(name="footer")
</template>

<script lang="ts" setup>
withDefaults(defineProps<{
	noGap?: boolean
	flexContent?: boolean
	scrollable?: boolean
	type?: 'default' | 'primary' | 'danger' | 'success' | 'warning' | 'info'
	title?: string
}>(), {
	scrollable: false,
	noGap: true,
	flexContent: false,
	type: 'default'
})
</script>

<style lang="scss" scoped>
.KPanel {
	--current-panel-bg: var(--panel-bg-default);
	--current-panel-header-bg: var(--panel-header-bg-default);
	--current-panel-footer-bg: var(--panel-footer-bg-default);

	border-radius: var(--border-radius-lg);
	border-style: var(--panel-border-style, solid);
	border-width: var(--panel-border-width, 1px);
	border-color: var(--panel-border-color, var(--border-color-light));
	box-shadow: var(--shadow-md);
	background-color: color-mix(in srgb, var(--current-panel-bg), transparent calc((1 - var(--panel-bg-opacity)) * 100%));
	backdrop-filter: var(--panel-backdrop-filter, blur(var(--panel-blur)));
	width: 100%;
	min-width: 0;
	display: flex;
	flex-direction: column;
	overflow: hidden;
	transition: transform var(--transition-normal), box-shadow var(--transition-normal);
	box-sizing: border-box;

	&.type-primary {
		--current-panel-bg: var(--panel-bg-primary);
		--current-panel-header-bg: var(--panel-header-bg-primary);
		--current-panel-footer-bg: var(--panel-footer-bg-primary);
	}
	&.type-success {
		--current-panel-bg: var(--panel-bg-success);
		--current-panel-header-bg: var(--panel-header-bg-success);
		--current-panel-footer-bg: var(--panel-footer-bg-success);
	}
	&.type-warning {
		--current-panel-bg: var(--panel-bg-warning);
		--current-panel-header-bg: var(--panel-header-bg-warning);
		--current-panel-footer-bg: var(--panel-footer-bg-warning);
	}
	&.type-danger {
		--current-panel-bg: var(--panel-bg-danger);
		--current-panel-header-bg: var(--panel-header-bg-danger);
		--current-panel-footer-bg: var(--panel-footer-bg-danger);
	}
	&.type-info {
		--current-panel-bg: var(--panel-bg-info);
		--current-panel-header-bg: var(--panel-header-bg-info);
		--current-panel-footer-bg: var(--panel-footer-bg-info);
	}

	&:hover {
		//transform: translateY(-2px);
		box-shadow: var(--shadow-lg);
	}

	.full-height {
		height: 100%;
		min-height: 0;
	}

	&--header {
		padding: var(--gap-md);
		background: var(--panel-header-bg, color-mix(in srgb, var(--current-panel-header-bg), transparent 92%));
		border-bottom: 1px solid var(--border-color-light);
		font-weight: var(--font-weight-semibold);
		color: var(--panel-header-color, var(--font-color-heading));
		font-size: var(--font-size-lg);
	}

	&--content {
		padding: var(--gap-md);
		flex: 1;
		min-height: 0;
		color: var(--font-color-primary);
		
		&.scrollable {
			overflow-y: auto;
		}

		&.flex-content {
			display: flex;
			flex-direction: column;
		}
	}

	&--footer {
		padding: var(--gap-md);
		background-color: color-mix(in srgb, var(--current-panel-footer-bg), transparent 92%);
		border-top: 1px solid var(--border-color-light);
	}
}
</style>
