<template lang="pug">
h1 Toast
p.api-description Use the KToast component to display temporary notifications and informative messages to the user.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		KGrid(direction="column" :no-gap="false")
			ShowcaseViewer(title="Basic Toast")
				template(#showcase)
					KButton(@click="showBasic = true") Show Basic Toast
					KToast(v-model="showBasic" text="This is a basic toast message")
				template(#code)
					CodeBlock
						pre(v-pre).
							KButton(@click="showBasic = true") Show Basic Toast
							KToast(v-model="showBasic" text="This is a basic toast message")

			ShowcaseViewer(title="Teleport (Fixed Positioning)")
				template(#showcase)
					KButton(@click="showTeleport = true") Show Teleported Toast (Top-Right)
					KToast(v-model="showTeleport" text="I am teleported to body!" :teleport="true" type="success")
				template(#code)
					CodeBlock
						pre(v-pre).
							KButton(@click="showTeleport = true") Show Teleported Toast
							KToast(v-model="showTeleport" text="I am teleported to body!" :teleport="true" type="success")

			ShowcaseViewer(title="Variants")
				template(#showcase)
					KGrid(wrap="wrap" :no-gap="false")
						KButton(@click="showInfo = true" type="info") Info Toast
						KButton(@click="showSuccess = true" type="success") Success Toast
						KButton(@click="showWarning = true" type="warning") Warning Toast
						KButton(@click="showError = true" type="danger") Error Toast
						
						KToast(v-model="showInfo" text="Informative message" type="info")
						KToast(v-model="showSuccess" text="Operation successful!" type="success")
						KToast(v-model="showWarning" text="Watch out for this..." type="warning")
						KToast(v-model="showError" text="Something went wrong!" type="error")
				template(#code)
					CodeBlock
						pre(v-pre).
							KToast(v-model="showInfo" text="Informative message" type="info")
							KToast(v-model="showSuccess" text="Operation successful!" type="success")
							KToast(v-model="showWarning" text="Watch out for this..." type="warning")
							KToast(v-model="showError" text="Something went wrong!" type="error")

			ShowcaseViewer(title="Custom Timeout")
				template(#showcase)
					KGrid(direction="column")
						KButton(@click="showLong = true") Show Long Toast (10s)
						KButton(@click="showNoTimeout = true") Show Persistent Toast
						
						KToast(v-model="showLong" text="I will stay for 10 seconds" :timeout="10000")
						KToast(v-model="showNoTimeout" text="I won't disappear until you close me" :timeout="0")
				template(#code)
					CodeBlock
						pre(v-pre).
							KToast(v-model="showLong" text="I will stay for 10 seconds" :timeout="10000")
							KToast(v-model="showNoTimeout" text="I won't disappear until you close me" :timeout="0")

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) Attributes
				p.api-description Configure the KToast component using these attributes.
				table.api-table
					thead
						tr
							th Name
							th Type
							th Default
							th Description
					tbody
						tr
							td v-model
							td boolean
							td false
							td Controls the visibility of the toast.
						tr
							td text
							td string
							td ''
							td The message content to display.
						tr
							td timeout
							td number
							td 3000
							td Auto-hide delay in milliseconds. Set to 0 to disable auto-hide.
						tr
							td teleport
							td boolean
							td false
							td Whether to teleport the toast to document body (fixed positioning).
						tr
							td type
							td string
							td 'info'
							td Style variant: 'primary', 'success', 'warning', 'danger', 'info', 'error', 'default'.
			KPanel
				template(#header) Events
				p.api-description Listen to these events emitted by the KToast component.
				table.api-table
					thead
						tr
							th Name
							th Payload
							th Description
					tbody
						tr
							td update:modelValue
							td boolean
							td Emitted when toast visibility changes (for v-model).
						tr
							td close
							td void
							td Emitted when toast auto-hides or is dismissed.
</template>

<script lang="ts" setup>
import { ref } from 'vue'
const showBasic = ref(false)
const showTeleport = ref(false)
const showInfo = ref(false)
const showSuccess = ref(false)
const showWarning = ref(false)
const showError = ref(false)
const showLong = ref(false)
const showNoTimeout = ref(false)
</script>

<style lang="sass"></style>
