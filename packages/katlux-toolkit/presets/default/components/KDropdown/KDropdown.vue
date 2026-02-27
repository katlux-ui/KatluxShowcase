<template lang="pug">
.KDropdown(v-if="open" v-click-outside="clickoutside")
	KPanel.KDropdown-container(:class="{'fullWidth': fullWidth}")
		slot
</template>

<script lang="ts" setup>
const props = defineProps<{
	open: boolean
	fullWidth: boolean
	clickoutside: () => void
}>()
</script>

<style lang="scss" scoped>
.KDropdown {
	position: relative;
	.KPanel {
		position: absolute;
		max-width: 100%;
		left: 0px;
		top: var(--component-gap);
		
		z-index: 2;
		&.fullWidth {
			//width: 100%;
			width: unset;
			max-width: unset;
		}
		:deep {
			.KPanel--content {
				padding: var(--component-gap);
			}
		}

	}
}
</style>
