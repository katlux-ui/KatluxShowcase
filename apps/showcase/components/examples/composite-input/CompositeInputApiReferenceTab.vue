<template lang="pug">
KGrid(direction="column")
	KPanel
		template(#header) Attributes
		p.api-description Attributes for configuring KCompositeInput behavior.
		table.api-table
			thead
				tr
					th Name
					th Type
					th Default
					th Description
			tbody
				tr
					td label
					td string
					td ''
					td There will be a label.
				tr
					td selectionValue
					td any
					td null
					td The currently active selection item (object or primitive)
				tr
					td inputValue
					td any
					td ''
					td Current value of the active selection's input
				tr
					td modelValue (v-model)
					td 
						NuxtLink(to="/components/interfaces/ICompositeItem") ICompositeItem[]
					td []
					td The full collection of all entered values per selection
				tr
					td dataProvider
					td 
						NuxtLink(to="/providers/classes/ADataProvider") ADataProvider
					td -
					td Data source for the selection combobox
				tr
					td type
					td string
					td 'textbox'
					td Default input type: 'textbox', 'textarea', 'maskedtextbox', 'combobox', 'datepicker', 'datetimepicker', 'hourpicker'. Can be overridden per-selection via inputConfig.
				tr
					td selectionSide
					td string
					td 'left'
					td Side where the selection combobox is rendered: 'left' or 'right'
				tr
					td inputType
					td string
					td 'text'
					td Default HTML input type for 'textbox' variant. Can be overridden per-selection via inputConfig.
				tr
					td mask
					td string
					td ''
					td Default mask pattern for 'maskedtextbox' variant. Can be overridden per-selection via inputConfig.
				tr
					td labelField
					td string
					td 'label'
					td Field name to display in the selection combobox
				tr
					td valueField
					td string
					td 'value'
					td Field name to use as internal value/key for selection
				tr
					td placeholder
					td string
					td 'Select...'
					td Placeholder for the selection combobox
				tr
					td inputPlaceholder
					td string
					td ''
					td Default placeholder for the main input. Can be overridden per-selection via inputConfig.
				tr
					td searchbox
					td boolean
					td false
					td Enable live filtering for selection side
				tr
					td showClear
					td boolean
					td false
					td Default show clear button for the main input. Can be overridden per-selection via inputConfig.
				tr
					td teleportTo
					td string
					td -
					td Target element for dropdown teleportation
				tr
					td inputConfigField
					td string
					td 'inputConfig'
					td Field name on selection items that contains the per-item #[NuxtLink(to="/components/interfaces/ICompositeInputConfig") ICompositeInputConfig] object
				tr
					td validateAll
					td boolean
					td false
					td When false (default), only the active selection's input is validated. When true, all items in the collection are validated.
				tr
					td validation
					td 'success' | 'warning' | 'error' | null
					td null
					td Global semantic validation state. Per-selection inputConfig.validation takes priority.
				tr
					td validationText
					td string
					td ''
					td Global validation message. Per-selection inputConfig.validationText takes priority.

		h4.mt-6.mb-2 
			NuxtLink(to="/components/interfaces/ICompositeInputConfig") ICompositeInputConfig (Per-Selection)
		p.api-description Each item in the selection dataProvider can optionally include an inputConfig field to customize the input component rendered when that item is selected.
		table.api-table
			thead
				tr
					th Property
					th Type
					th Description
			tbody
				tr
					td type
					td CompositeInputType
					td Input component type to render for this selection
				tr
					td inputType
					td string
					td HTML input type for textbox ('text', 'email', 'tel', etc.)
				tr
					td mask
					td string
					td Mask pattern for maskedtextbox
				tr
					td placeholder
					td string
					td Input placeholder text
				tr
					td showClear
					td boolean
					td Show clear button
				tr
					td inputDataProvider
					td ADataProvider
					td For combobox type: separate data source for the secondary input
				tr
					td inputLabelField
					td string
					td For combobox type: label field for the secondary combobox
				tr
					td inputValueField
					td string
					td For combobox type: value field for the secondary combobox
				tr
					td inputSearchbox
					td boolean
					td For combobox type: enable searchbox in the secondary combobox
				tr
					td validation
					td string
					td Per-selection validation state ('success', 'warning', 'error')
				tr
					td validationText
					td string
					td Per-selection validation message

		h4.mt-6.mb-2 Events
		table.api-table
			thead
				tr
					th Name
					th Payload
					th Description
			tbody
				tr
					td update:selectionValue
					td any
					td Fired when a different selection item is picked
				tr
					td update:inputValue
					td any
					td Fired when the active input value changes
				tr
					td update:modelValue
					td ICompositeItem[]
					td Fired when any value in the collection is updated (for v-model binding)
</template>

