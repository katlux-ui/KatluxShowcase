<template lang="pug">
	.layout
		AppHeader
		aside.template-aside
			UIAccordion
				UIAccordionItem(title="Starting Template" :isOpen="isStartingTemplateOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('starting/creating')" @click="navigateToTemplate('starting/creating')" isLink=true) Creating one
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('starting/components')" @click="navigateToTemplate('starting/components')" isLink=true) Adding components
				UIAccordionItem(title="Existing Template" :isOpen="isExistingTemplateOpen")
					UIGrid(direction="column" align="stretch")
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('existing/copy')" @click="navigateToTemplate('existing/copy')" isLink=true) Copy code
						UIButton(size="small" type="primary" :disabled="isCurrentRoute('existing/install')" @click="navigateToTemplate('existing/install')" isLink=true) Install
		main.content
			slot
		AppFooter
</template>

<script lang="ts" setup>
	const route = useRoute()

	function navigateToTemplate(path: string) {
		navigateTo(`/templates/${path}`)
	}

	// Determine which accordion section should be open
	const isStartingTemplateOpen = computed(() => {
		return route.path.startsWith('/templates/starting')
	})
	const isExistingTemplateOpen = computed(() => {
		return route.path.startsWith('/templates/existing')
	})

	// Check if a button should be disabled (matches current route)
	function isCurrentRoute(templatePath: string) {
		return route.path === `/templates/${templatePath}`
	}
</script>

<style lang="scss">
	body {
		margin: 0px;
		padding: 0px;
		background-color: var(--background-color-light);
		font-family: var(--font-family);
	}
	ul {
		list-style-type: none;
		padding: 0px;
		margin: 0px;
	}
	.layout {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		> * {
			flex: 1;
		}
		
		aside {
			max-width: 200px;
			padding: 20px;
		}
		main {
			padding: 20px;
			max-width: calc(100% - 200px);
			box-sizing: border-box;
		}
	}
</style>
