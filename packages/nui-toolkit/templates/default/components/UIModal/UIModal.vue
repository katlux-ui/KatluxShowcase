<template lang="pug">
.modal(v-if="opened")
	.layover(@click.self="closeModal()")
		UIPanel(no-gap flex-content scrollable).modal-container
			template(#header)
				slot(name="header")
			slot(name="content")
			template(#footer)
				slot(name="footer")
</template>

<script lang="ts" setup>
const props = defineProps<{
	opened: boolean
	closeModal: () => void
}>()
</script>

<style lang="scss" scoped>
.modal {
	.layover {
		position: fixed;
		background-color: var(--modal-overlay-bg);
		left: 0px;
		right: 0px;
		top: 0px;
		bottom: 0px;
		z-index: 2;
		.modal-container {
			bottom: 0;
			max-height: 600px;
			height: 80%;
			max-width: 700px;
			min-width: 500px;

			left: 0;
			margin: auto;
			position: absolute;
			right: 0;
			top: 0;
			z-index: 2;
		}
	}
}
</style>
