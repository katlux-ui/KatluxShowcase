<template lang="pug">
	Accordion()
		AccordionItem(title="title1" :isOpen="true") accordion content
		AccordionItem(title="title1") accordion content
		AccordionItem(title="title1") accordion content
		AccordionItem(title="title1") accordion content
		AccordionItem(title="title1") accordion content
		AccordionItem(title="title1") accordion content


</template>

<script lang="ts" setup>
	import Accordion from '@/components/UIToolkit/presentation/UIAccordion/index.vue'
	import AccordionItem from '@/components/UIToolkit/presentation/UIAccordion/accordion-item.vue'
</script>

<style lang="sass"></style>
