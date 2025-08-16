<template lang="pug">
UIPanel
	UIAccordion
		UIAccordionItem(title="Section 1" :isOpen="true")
			p This is the first accordion section content.
			p It can contain multiple paragraphs and other elements.
		
		UIAccordionItem(title="Section 2")
			p This is the second accordion section.
			p You can put any content here including:
			ul
				li Lists
				li Buttons
				li Forms
				li Other components
		
		UIAccordionItem(title="Section 3")
			p This section demonstrates more complex content.
			UIButton(type="primary") Action Button
			UIButton(type="secondary") Another Button
		
		UIAccordionItem(title="Section 4")
			p This is a longer section with more detailed content.
			p Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.
			p Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.



</template>

<script lang="ts" setup></script>

<style lang="sass"></style>
