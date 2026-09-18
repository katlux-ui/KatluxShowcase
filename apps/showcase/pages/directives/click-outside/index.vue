<template lang="pug">
.click-outside-page
	h1 Click Outside Directive
	p.description A Vue directive that detects clicks outside of an element and triggers a callback function.
	
	// Example 1: Simple dropdown
	.example-section
		h4 Dropdown Example
		.dropdown-container(v-click-outside="closeDropdown")
			button.dropdown-trigger(@click="toggleDropdown") {{ selectedOption || 'Select an option' }}
			.dropdown-menu(v-if="isDropdownOpen")
				.dropdown-item(
					v-for="option in options"
					:key="option"
					@click="selectOption(option)"
				) {{ option }}
	
	// Example 2: Modal-like box
	.example-section
		h4 Modal Example
		button.modal-trigger(@click="showModal = true") Open Modal
		.modal-overlay(v-if="showModal" v-click-outside="closeModal")
			.modal-content
				h5 Modal Content
				p Click outside this modal to close it!
				button.close-btn(@click="closeModal") Close
	
	// Example 3: Tooltip
	.example-section
		h4 Tooltip Example
		.tooltip-container(v-click-outside="closeTooltip")
			button.tooltip-trigger(@click="toggleTooltip") Hover for tooltip
			.tooltip(v-if="isTooltipOpen")
				| This is a tooltip that closes when you click outside!
</template>

<script setup lang="ts">
	const isDropdownOpen = ref(false)
	const showModal = ref(false)
	const isTooltipOpen = ref(false)
	const selectedOption = ref('')

	const options = ['Option 1', 'Option 2', 'Option 3', 'Option 4']

	function toggleDropdown() {
		isDropdownOpen.value = !isDropdownOpen.value
	}

	function closeDropdown() {
		isDropdownOpen.value = false
	}

	function selectOption(option: string) {
		selectedOption.value = option
		isDropdownOpen.value = false
	}

	function closeModal() {
		showModal.value = false
	}

	function toggleTooltip() {
		isTooltipOpen.value = !isTooltipOpen.value
	}

	function closeTooltip() {
		isTooltipOpen.value = false
	}
</script>

<style lang="scss" scoped>
	.click-outside-page {
		padding: 20px;
		max-width: 800px;
		margin: 0 auto;
	}

	.description {
		color: var(--font-color-secondary);
		margin-bottom: 30px;
		font-size: 16px;
	}

	.example-section {
		margin-bottom: 40px;
		padding: 25px;
		border: 1px solid var(--border-color-light);
		border-radius: 8px;
		background: var(--panel-bg-default, var(--background-color-light));

		h4 {
			margin-top: 0;
			margin-bottom: 20px;
			color: var(--font-color-heading);
			font-size: 18px;
		}
	}

	.dropdown-container {
		position: relative;
		display: inline-block;
	}

	.dropdown-trigger {
		padding: 10px 15px;
		background: #007bff;
		color: white;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 14px;

		&:hover {
			background: #0056b3;
		}
	}

	.dropdown-menu {
		position: absolute;
		top: 100%;
		left: 0;
		background: var(--panel-bg-default, var(--background-color-light));
		border: 1px solid var(--border-color-light);
		border-radius: 4px;
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
		z-index: 1000;
		min-width: 150px;
		margin-top: 2px;
	}

	.dropdown-item {
		padding: 10px 15px;
		cursor: pointer;
		border-bottom: 1px solid var(--border-color-light);
		font-size: 14px;
		color: var(--font-color-primary);

		&:hover {
			background: var(--neutral-200);
		}

		&:last-child {
			border-bottom: none;
		}
	}

	.modal-overlay {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background: rgba(0, 0, 0, 0.5);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
	}

	.modal-content {
		background: var(--panel-bg-default, var(--background-color-light));
		padding: 30px;
		border-radius: 8px;
		max-width: 400px;
		text-align: center;
		box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);

		h5 {
			margin-top: 0;
			margin-bottom: 15px;
			color: var(--font-color-heading);
		}

		p {
			margin-bottom: 20px;
			color: var(--font-color-primary);
		}
	}

	.modal-trigger,
	.close-btn {
		padding: 10px 20px;
		background: #28a745;
		color: white;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		margin: 5px;
		font-size: 14px;

		&:hover {
			background: #218838;
		}
	}

	.close-btn {
		background: #dc3545;

		&:hover {
			background: #c82333;
		}
	}

	.tooltip-container {
		position: relative;
		display: inline-block;
	}

	.tooltip-trigger {
		padding: 10px 15px;
		background: #6c757d;
		color: white;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 14px;

		&:hover {
			background: #5a6268;
		}
	}

	.tooltip {
		position: absolute;
		top: 100%;
		left: 0;
		background: #333;
		color: white;
		padding: 10px;
		border-radius: 4px;
		white-space: nowrap;
		z-index: 1000;
		margin-top: 5px;
		font-size: 14px;

		&::before {
			content: '';
			position: absolute;
			top: -5px;
			left: 10px;
			width: 0;
			height: 0;
			border-left: 5px solid transparent;
			border-right: 5px solid transparent;
			border-bottom: 5px solid #333;
		}
	}
</style>
