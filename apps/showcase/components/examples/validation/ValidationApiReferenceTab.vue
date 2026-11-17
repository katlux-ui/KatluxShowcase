<template lang="pug">
KGrid(direction="column" gap="2rem")
	KPanel
		template(#header) Validation Attributes &amp; Types
		p.api-description The following attributes are supported by all Katlux form components (#[code KTextbox], #[code KMaskTextbox], #[code KTextarea], #[code KCombobox], #[code KRadiobox], #[code KCheckbox], #[code KDatePicker], #[code KDateTimePicker], #[code KTreePicker]).
		table.api-table
			thead
				tr
					th Prop Name
					th Type
					th Default
					th Description
			tbody
				tr
					td validation
					td 'success' | 'warning' | 'error' | null
					td null
					td Semantic validation state. Automatically styles borders, outlines, and icons using the active preset design tokens.
				tr
					td validationText
					td string
					td ''
					td Text feedback displayed immediately beneath the component when validation is active.
	KPanel
		template(#header) Semantic Color Standards
		table.api-table
			thead
				tr
					th Semantic State
					th CSS Token
					th Recommended Use Case
			tbody
				tr
					td success
					td var(--success-500)
					td Confirms valid input, available username, verified email, or strong password.
				tr
					td warning
					td var(--warning-500)
					td Incomplete input, approaching character limit, password strength warnings, or asynchronous checks in-flight.
				tr
					td error
					td var(--danger-500)
					td Required field missing, invalid format, constraint violation, or server conflict.
				tr
					td null / default
					td var(--border-color)
					td Untouched, neutral clean state before user interaction or evaluation.
</template>

<style lang="scss" scoped>
.api-description {
	color: var(--font-color-secondary);
	margin-bottom: 2rem;
	font-size: 1rem;
	line-height: 1.6;
	code {
		background-color: var(--neutral-200);
		color: var(--font-color-primary);
		padding: 0.15rem 0.4rem;
		border-radius: var(--border-radius-sm);
		font-size: 0.9em;
	}
}
.api-table {
	width: 100%;
	border-collapse: collapse;
	margin-top: 0.5rem;
	th, td {
		padding: 0.75rem 1rem;
		text-align: left;
		border-bottom: 1px solid var(--neutral-200);
		font-size: 0.875rem;
	}
	th { background: var(--neutral-100); font-weight: 600; color: var(--font-color-primary); }
	td {
		color: var(--font-color-secondary);
		&:first-child { font-family: monospace; color: var(--font-color-primary); font-weight: 600; }
	}
}
</style>

