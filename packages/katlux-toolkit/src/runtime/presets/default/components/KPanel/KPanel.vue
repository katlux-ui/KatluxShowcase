<template lang="pug">
.KPanel
	KGrid(direction="column" align="strech" :no-gap="noGap" wrap="nowrap").full-height
		.KPanel--header(v-if="$slots.header")
			slot(name="header")
		.KPanel--content(:class="{'flex-content': flexContent, 'scrollable': scrollable}")
			slot
		.KPanel--footer(v-if="$slots.footer")
			slot(name="footer")
</template>

<script lang="ts" setup>
const props = withDefaults(defineProps<{
	noGap?: boolean
	flexContent?: boolean
	scrollable?: boolean
}>(), {
	scrollable: false,
	noGap: false,
	flexContent: false
})
</script>

<style lang="scss" scoped>
.KPanel {
	border-radius: var(--border-radius-lg);
	border: 1px solid var(--neutral-200);
	box-shadow: var(--shadow-md);
	background-color: color-mix(in srgb, var(--yellow-300), transparent 99%);
	backdrop-filter: blur(8px);
	width: 100%;
	display: flex;
	flex-direction: column;
	overflow: hidden;
	transition: transform var(--transition-normal), box-shadow var(--transition-normal);

	&:hover {
		transform: translateY(-2px);
		box-shadow: var(--shadow-lg);
	}

	.full-height {
		height: 100%;
	}

	&--header {
		padding: var(--gap-md);
		background-color: color-mix(in srgb, var(--yellow-500), transparent 92%);
		border-bottom: 1px solid var(--neutral-200);
		font-weight: var(--font-weight-semibold);
		color: var(--font-color-heading);
		font-size: var(--font-size-lg);
	}

	&--content {
		padding: var(--gap-md);
		flex: 1;
		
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
		background-color: color-mix(in srgb, var(--blue-100), transparent 92%);
		border-top: 1px solid var(--neutral-200);
	}
}
</style>
