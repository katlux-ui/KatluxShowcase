<template lang="pug">
h1 Alert
p.api-description Use the #[code KAlert] component to display contextual feedback messages. Alerts come in four types (#[code info], #[code success], #[code warning], #[code danger]) and support optional titles, rich slot content, and smooth dismiss animations.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		KGrid(direction="column" gap="lg")
			ShowcaseViewer(title="Alert Types")
				template(#showcase)
					KGrid(direction="column" gap="sm")
						KAlert(type="info") This is an informational message.
						KAlert(type="success") Your changes have been saved successfully.
						KAlert(type="warning") Please review the following before continuing.
						KAlert(type="danger") An error occurred. Please try again.
				template(#code)
					CodeBlock(lang="pug")
						pre(v-pre).
							KAlert(type="info") This is an informational message.
							KAlert(type="success") Your changes have been saved successfully.
							KAlert(type="warning") Please review the following before continuing.
							KAlert(type="danger") An error occurred. Please try again.

			ShowcaseViewer(title="With Title")
				template(#showcase)
					KGrid(direction="column" gap="sm")
						KAlert(type="info" title="Note") Files are processed asynchronously and may take a moment.
						KAlert(type="success" title="Done!") The import completed with no errors.
						KAlert(type="warning" title="Action Required") Your session will expire in 5 minutes.
						KAlert(type="danger" title="Oops!") We could not connect to the server. Check your network connection.
				template(#code)
					CodeBlock(lang="pug")
						pre(v-pre).
							KAlert(type="info" title="Note") Files are processed asynchronously.
							KAlert(type="success" title="Done!") The import completed with no errors.
							KAlert(type="warning" title="Action Required") Your session will expire in 5 minutes.
							KAlert(type="danger" title="Oops!") We could not connect to the server.

			ShowcaseViewer(title="Dismissible")
				template(#showcase)
					KGrid(direction="column" gap="sm")
						KAlert(type="info" title="Dismissible" :dismissible="true") Click the × button to dismiss this alert. It fades out with a smooth transition.
						KAlert(type="success" :dismissible="true") Task completed. This notification will disappear when dismissed.
				template(#code)
					CodeBlock(lang="pug")
						pre(v-pre).
							KAlert(type="info" title="Dismissible" :dismissible="true")
								| Click × to dismiss this alert.
							KAlert(type="success" :dismissible="true")
								| Task completed.

			ShowcaseViewer(title="Two-Way Binding with v-model")
				template(#showcase)
					KGrid(direction="column" gap="sm")
						div(style="margin-bottom: 8px;")
							KButton(@click="showAlert = true" :disabled="showAlert") Restore Alert
						KAlert(v-model="showAlert" type="warning" title="Controlled Visibility" :dismissible="true")
							| This alert's visibility is controlled with #[code v-model="showAlert"]. You can dismiss it with the × button or restore it using the button above.
				template(#code)
					CodeBlock(lang="pug")
						pre(v-pre).
							KButton(@click="showAlert = true" :disabled="showAlert") Restore Alert
							KAlert(v-model="showAlert" type="warning" title="Controlled Visibility" :dismissible="true")
								| This alert's visibility is controlled with v-model.

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Props
				p.api-description Configure the #[code KAlert] component using these props.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td v-model / modelValue
							td #[code boolean]
							td #[code true]
							td Controls alert visibility with two-way binding. Set to false when dismissed.
						tr
							td type
							td #[code 'info' | 'success' | 'warning' | 'danger']
							td #[code 'info']
							td Sets the visual style and semantic context of the alert.
						tr
							td title
							td #[code string]
							td #[code undefined]
							td Optional bold heading displayed above the alert body content.
						tr
							td dismissible
							td #[code boolean]
							td #[code false]
							td When true, displays an × button. Clicking it hides the alert with a fade-out transition.
						tr
							td icon
							td #[code string]
							td #[code undefined]
							td Custom icon name to override the default type icon.
						tr
							td hideIcon
							td #[code boolean]
							td #[code false]
							td When true, hides the leading status icon.

			KPanel
				template(#header) Events
				table.api-table
					thead
						tr
							th Name
							th Payload
							th Description
					tbody
						tr
							td update:modelValue
							td #[code (value: boolean)]
							td Emitted when alert visibility changes (e.g. dismissed).
						tr
							td dismiss
							td #[code void]
							td Emitted after the user clicks the × dismiss button and the alert is hidden.

			KPanel
				template(#header) Slots
				table.api-table
					thead
						tr
							th Name
							th Description
					tbody
						tr
							td default
							td The main body content of the alert. Can contain plain text or any HTML/Vue elements.
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const showAlert = ref(true)
</script>

<style lang="scss" scoped>
.api-description {
	margin-bottom: 1rem;
	line-height: 1.6;
}
</style>
