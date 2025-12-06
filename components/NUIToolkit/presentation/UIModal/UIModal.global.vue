<script setup lang="ts">
	var opened = ref(false)
	function openModal() {
		opened.value = true
	}
	function closeModal() {
		opened.value = false
	}
	defineExpose({
		openModal,
		closeModal,
	})
</script>

<template lang="pug">
	.modal(v-if="opened")
		.layover(@click.self="closeModal()")
			UIPanel(no-gap flex-content).modal-container
				template(#header)
					slot(name="header")
				slot(name="content")
				template(#footer)
					slot(name="footer")
</template>

<style lang="scss">
	.modal {
		.layover {
			position: fixed;
			background-color: rgba($layover, 0.5);
			left: 0px;
			right: 0px;
			top: 0px;
			bottom: 0px;
			z-index: 1;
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
