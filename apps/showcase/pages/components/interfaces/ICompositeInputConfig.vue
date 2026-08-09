<template lang="pug">
h1 ICompositeInputConfig Interface
p.api-description Defines per-selection input configuration overrides on options passed to KCompositeInput.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) Per-Item Input Configuration
					p Customize secondary input type, masks, placeholders, and validation on a per-selection item basis.
			template(#code)
				CodeBlock(lang="typescript")
					pre(v-pre).
						const contactTypes = [
						    { 
						        label: 'Email', 
						        code: 'email', 
						        inputConfig: { 
						            type: 'textbox', 
						            inputType: 'email', 
						            placeholder: 'user@example.com' 
						        } 
						    },
						    { 
						        label: 'Phone', 
						        code: 'phone', 
						        inputConfig: { 
						            type: 'maskedtextbox', 
						            mask: '+99 (999) 999-9999' 
						        } 
						    }
						]
	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Properties
				p.api-description Properties available on ICompositeInputConfig.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td type
							td 'textbox' | 'textarea' | 'maskedtextbox' | 'combobox' | 'datepicker' | 'datetimepicker' | 'hourpicker'
							td Input component variant to render for this item
						tr
							td inputType
							td string
							td HTML input type for textbox variant ('email', 'tel', 'number', etc.)
						tr
							td mask
							td string
							td Mask pattern for maskedtextbox variant
						tr
							td placeholder
							td string
							td Input placeholder text
						tr
							td showClear
							td boolean
							td Show clear button for the input
						tr
							td inputDataProvider
							td ADataProvider
							td For combobox type: separate data source for secondary combobox
						tr
							td inputLabelField
							td string
							td For combobox type: label field name
						tr
							td inputValueField
							td string
							td For combobox type: value field name
						tr
							td inputSearchbox
							td boolean
							td For combobox type: enable searchbox
						tr
							td inputFormat
							td string
							td For date/time pickers: date or time format pattern
						tr
							td validation
							td 'success' | 'warning' | 'error' | null
							td Per-selection validation state
						tr
							td validationText
							td string
							td Per-selection validation feedback message
</template>
<script lang="ts" setup>
	definePageMeta({})
</script>
<style lang="sass"></style>
