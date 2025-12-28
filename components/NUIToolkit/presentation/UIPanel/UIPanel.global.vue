<template lang="pug">
	.UIPanel
		UIGrid(direction="column" align="strech" :no-gap="noGap" wrap="nowrap").full-height
			.UIPanel--header(v-if="$slots.header")
				slot(name="header")
			.UIPanel--content(:class="{'flex-content': flexContent}")
				slot
			.UIPanel--footer(v-if="$slots.footer")
				slot(name="footer")
</template>
<script lang="ts" setup>
	const props = defineProps({
		noGap: {
			type: Boolean,
			default: true,
		},
		flexContent: {
			type: Boolean,
			default: false,
		},
	})
</script>
<style lang="scss">
	.UIPanel {
		border-radius: $box-border-radius;
		//overflow: hidden;
		border: $box-border;
		box-shadow: $box-shadow;
		background-color: $background-color-light;
		width: 100%;

		.full-height {
			height: 100%;
		}
		&--header {
			padding: $component-gap;
			background-color: $background-color-medium;
		}
		&--content {
			padding: $box-padding;
			overflow-y: auto;
			&.flex-content {
				flex-grow: 1;
			}
		}
		&--footer {
			padding: $box-padding;
		}
	}
</style>
