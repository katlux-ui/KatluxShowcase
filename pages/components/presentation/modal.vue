<template lang="pug">
	UIButton(type="primary" @click="openModal") Open Modal
	UIModal(ref="modalRef")
		template(#header) example modal
		template(#content)
			UIButton button 1
			p explanation explanation
		template(#footer)
			UIGrid(justify="space-between")
				UIButton(type="success") Save
				UIButton(type="danger" @click="cancel") Cancel

</template>

<script lang="ts" setup>
	const modalRef = ref()

	function openModal() {
		modalRef.value?.openModal()
	}
	function cancel() {
		modalRef.value?.closeModal()
	}
</script>

<style lang="sass"></style>
