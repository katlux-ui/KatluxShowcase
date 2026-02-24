<template lang="pug">
	KButton(type="primary" @click="openModal") Open Modal
	KModal(ref="modalRef")
		template(#header) example modal
		template(#content)
			KButton button 1
			p explanation explanation
		template(#footer)
			KGrid(justify="space-between")
				KButton(type="success") Save
				KButton(type="danger" @click="cancel") Cancel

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
