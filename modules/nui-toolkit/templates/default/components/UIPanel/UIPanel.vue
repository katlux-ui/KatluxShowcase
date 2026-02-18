<template lang="pug">
.UIPanel
	UIGrid(direction="column" align="strech" :no-gap="noGap" wrap="nowrap").full-height
		.UIPanel--header(v-if="$slots.header")
			slot(name="header")
		.UIPanel--content(:class="{'flex-content': flexContent, 'scrollable': scrollable}")
			slot
		.UIPanel--footer(v-if="$slots.footer")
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
.UIPanel {
	border-radius: var(--box-border-radius);
	border: var(--box-border);
	box-shadow: var(--box-shadow);
	background-color: var(--background-color-light);
	width: 100%;

	.full-height {
		height: 100%;
	}
	&--header {
		padding: var(--component-gap);
		background-color: var(--background-color-medium);
	}
	&--content {
		padding: var(--box-padding);
		// overflow-y: auto; // removed default scrolling to allow visible overflow
		
		&.scrollable {
			overflow-y: auto;
		}

		&.flex-content {
			flex-grow: 1;
		}
	}
	&--footer {
		padding: var(--box-padding);
	}
}
</style>
