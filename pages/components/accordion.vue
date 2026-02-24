<template lang="pug">
KPanel
	KAccordion
		KAccordionItem(title="Section 1" :isOpen="true")
			p This is the first accordion section content.
			p It can contain multiple paragraphs and other elements.
		
		KAccordionItem(title="Section 2")
			p This is the second accordion section.
			p You can put any content here including:
			ul
				li Lists
				li Buttons
				li Forms
				li Other components
		
		KAccordionItem(title="Section 3")
			p This section demonstrates more complex content.
			KButton(type="primary") Action Button
			KButton(type="secondary") Another Button
		
		KAccordionItem(title="Section 4")
			p This is a longer section with more detailed content.
			p Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
			p Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.



</template>

<script lang="ts" setup></script>

<style lang="sass"></style>
