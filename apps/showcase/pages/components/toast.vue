<template lang="pug">
h1 Toast & Notification Queue
p.api-description Use the global useToast() composable or standalone KToast component to display notifications, feedback messages, and multi-position toast stacks.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		KGrid(direction="column" :no-gap="false")
			ShowcaseViewer(title="Global Toast Composable (useToast)")
				template(#showcase)
					KGrid(wrap="wrap" :no-gap="false")
						KButton(@click="triggerSuccess" type="success") Success Toast
						KButton(@click="triggerInfo" type="info") Info Toast
						KButton(@click="triggerWarning" type="warning") Warning Toast
						KButton(@click="triggerError" type="danger") Error Toast
						KButton(@click="triggerPrimary" type="primary") Primary Toast
				template(#code)
					CodeBlock
						pre(v-pre).
							const toast = useToast()

							toast.success('Changes saved successfully!')
							toast.info('New message arrived in inbox')
							toast.warning('Your storage is at 85% capacity')
							toast.error('Failed to sync changes with server')
							toast.primary('System upgrade is scheduled for midnight')

			ShowcaseViewer(title="Placement & Multi-Position Stacks")
				template(#showcase)
					KGrid(direction="column" :no-gap="false")
						p.description-text Trigger notifications in any screen anchor:
						KGrid(wrap="wrap" :no-gap="false")
							KButton(@click="triggerPosition('top-left')") Top Left
							KButton(@click="triggerPosition('top-center')") Top Center
							KButton(@click="triggerPosition('top-right')") Top Right
							KButton(@click="triggerPosition('bottom-left')") Bottom Left
							KButton(@click="triggerPosition('bottom-center')") Bottom Center
							KButton(@click="triggerPosition('bottom-right')") Bottom Right
				template(#code)
					CodeBlock
						pre(v-pre).
							const toast = useToast()

							toast.info('Top Left Alert', { position: 'top-left' })
							toast.info('Top Center Alert', { position: 'top-center' })
							toast.info('Top Right Alert', { position: 'top-right' })
							toast.info('Bottom Left Alert', { position: 'bottom-left' })
							toast.info('Bottom Center Alert', { position: 'bottom-center' })
							toast.info('Bottom Right Alert', { position: 'bottom-right' })

			ShowcaseViewer(title="Queue Stacking & Smooth Animations")
				template(#showcase)
					KGrid(wrap="wrap" :no-gap="false")
						KButton(@click="triggerMultiple" type="primary") Spawn 3 Stacking Toasts
						KButton(@click="clearAll" type="secondary") Clear All Toasts
				template(#code)
					CodeBlock
						pre(v-pre).
							const toast = useToast()

							// Spawn multiple toasts to observe stack layout and smooth reordering
							toast.info('First queued notification', { duration: 5000 })
							toast.warning('Second queued notification', { duration: 6000 })
							toast.success('Third queued notification', { duration: 7000 })

							// Or clear all active toasts at once
							toast.clear()

			ShowcaseViewer(title="Pause on Hover")
				template(#showcase)
					KButton(@click="triggerHoverPause" type="info") Trigger Hover-Pausing Toast (4s)
				template(#code)
					CodeBlock
						pre(v-pre).
							const toast = useToast()

							// Hovering the toast automatically freezes the countdown timer
							toast.info('Hover over me to pause the countdown timer!', {
								duration: 4000,
								pauseOnHover: true
							})

			ShowcaseViewer(title="Standalone Component Usage (v-model)")
				template(#showcase)
					KGrid(wrap="wrap" :no-gap="false")
						KButton(@click="showBasic = true") Show Basic Toast
						KButton(@click="showTeleport = true") Show Teleported Standalone
						KToast(v-model="showBasic" text="This is a basic standalone toast message")
						KToast(v-model="showTeleport" text="I am teleported to body directly!" :teleport="true" type="success")
				template(#code)
					CodeBlock
						pre(v-pre).
							KButton(@click="showBasic = true") Show Basic Toast
							KToast(v-model="showBasic" text="This is a basic standalone toast message")

							KButton(@click="showTeleport = true") Show Teleported Standalone
							KToast(v-model="showTeleport" text="I am teleported to body directly!" :teleport="true" type="success")

			ShowcaseViewer(title="Rich HTML & Actionable Content (Slots)")
				template(#showcase)
					KGrid(direction="column" :no-gap="false")
						p.description-text Standalone KToast supports custom HTML, badges, links, and action buttons via the default slot:
						KGrid(wrap="wrap" :no-gap="false")
							KButton(@click="showRich = true" type="primary") Show Rich HTML Toast
						KToast(v-model="showRich" :teleport="true" type="primary" :timeout="8000" title="Deployment Complete")
							.rich-toast-content
								.rich-toast-row
									span.rich-badge PROD
									span Build #[strong #428] deployed to Frankfurt region.
								.rich-toast-actions
									NuxtLink.rich-link(to="/components/button") View Release Notes &rarr;
									button.rich-action-btn(@click="onUndoClick") Rollback
				template(#code)
					CodeBlock
						pre(v-pre).
							KButton(@click="showRich = true" type="primary") Show Rich HTML Toast

							KToast(v-model="showRich" :teleport="true" type="primary" :timeout="8000" title="Deployment Complete")
								.rich-toast-content
									.rich-toast-row
										span.rich-badge PROD
										span Build #[strong #428] deployed to Frankfurt region.
									.rich-toast-actions
										NuxtLink.rich-link(to="/components/button") View Release Notes &rarr;
										button.rich-action-btn(@click="onUndoClick") Rollback

	KTabItem(title="API Reference")
		KGrid(direction="column")
			KPanel
				template(#header) useToast() Composable Methods
				p.api-description Programmatic methods provided by const toast = useToast().
				table.api-table
					thead
						tr
							th Method
							th Arguments
							th Returns
							th Description
					tbody
						tr
							td success(message, options?)
							td message: string, options?: Partial&lt;KToastOptions&gt;
							td string | number
							td Display a success notification.
						tr
							td error(message, options?)
							td message: string, options?: Partial&lt;KToastOptions&gt;
							td string | number
							td Display an error notification.
						tr
							td warning(message, options?)
							td message: string, options?: Partial&lt;KToastOptions&gt;
							td string | number
							td Display a warning notification.
						tr
							td info(message, options?)
							td message: string, options?: Partial&lt;KToastOptions&gt;
							td string | number
							td Display an informative notification.
						tr
							td primary(message, options?)
							td message: string, options?: Partial&lt;KToastOptions&gt;
							td string | number
							td Display a primary brand notification.
						tr
							td show(messageOrOptions, options?)
							td string | KToastOptions, options?: Partial&lt;KToastOptions&gt;
							td string | number
							td Core method to display any toast with full options.
						tr
							td dismiss(id)
							td id: string | number
							td void
							td Immediately dismiss a specific toast.
						tr
							td clear(position?)
							td position?: KToastPosition
							td void
							td Clear all active toasts or only those at a specific position.

			KPanel
				template(#header) KToastOptions
				p.api-description Configuration passed to useToast methods.
				table.api-table
					thead
						tr
							th Property
							th Type
							th Default
							th Description
					tbody
						tr
							td text
							td string
							td ''
							td Body text of the notification.
						tr
							td title
							td string
							td undefined
							td Optional bold title displayed above the text.
						tr
							td type
							td KToastType
							td 'info'
							td Variant: 'primary', 'success', 'warning', 'danger', 'info', 'error', 'default'.
						tr
							td duration
							td number
							td 3000
							td Auto-dismiss timeout in milliseconds (0 for persistent).
						tr
							td position
							td KToastPosition
							td 'top-right'
							td Placement: 'top-right', 'top-left', 'top-center', 'bottom-right', 'bottom-left', 'bottom-center'.
						tr
							td pauseOnHover
							td boolean
							td true
							td Freezes the auto-dismiss timer while user hovers the toast.
						tr
							td onClose
							td () =&gt; void
							td undefined
							td Callback executed when the toast is dismissed.

			KPanel
				template(#header) Standalone KToast Attributes
				p.api-description Configure the standalone KToast component.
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
							td Controls visibility of the toast.
						tr
							td text
							td string
							td ''
							td The message content to display.
						tr
							td title
							td string
							td ''
							td Optional title displayed above the content.
						tr
							td timeout
							td number
							td 3000
							td Auto-hide delay in milliseconds (0 to disable).
						tr
							td teleport
							td boolean
							td false
							td Teleport to document body (fixed positioning).
						tr
							td type
							td string
							td 'info'
							td Variant: 'primary', 'success', 'warning', 'danger', 'info', 'error', 'default'.
						tr
							td pauseOnHover
							td boolean
							td true
							td Freezes countdown while the mouse is hovering the toast.
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import { useToast, type KToastPosition } from '#toolkit/composables/useToast'

const toast = useToast()

const showBasic = ref(false)
const showTeleport = ref(false)
const showRich = ref(false)

const onUndoClick = () => {
	showRich.value = false
	toast.info('Deployment rollback initiated')
}

const triggerSuccess = () => toast.success('Changes saved successfully!')
const triggerInfo = () => toast.info('New system message arrived in your inbox')
const triggerWarning = () => toast.warning('Your cloud storage is at 85% capacity')
const triggerError = () => toast.error('Failed to sync changes with server')
const triggerPrimary = () => toast.primary('System upgrade is scheduled for midnight')

const triggerPosition = (pos: KToastPosition) => {
	toast.info(`Notification anchored to ${pos}`, {
		title: 'Position Anchor',
		position: pos,
		duration: 3500
	})
}

const triggerMultiple = () => {
	toast.info('First queued notification item', { duration: 5000 })
	setTimeout(() => {
		toast.warning('Second queued notification item', { duration: 6000 })
	}, 150)
	setTimeout(() => {
		toast.success('Third queued notification item', { duration: 7000 })
	}, 300)
}

const clearAll = () => {
	toast.clear()
}

const triggerHoverPause = () => {
	toast.info('Hover over me! My countdown timer will pause until your mouse leaves.', {
		title: 'Hover Pausing Enabled',
		duration: 4000,
		pauseOnHover: true
	})
}
</script>

<style lang="scss" scoped>
.rich-toast-content {
	display: flex;
	flex-direction: column;
	gap: 6px;
	margin-top: 4px;

	.rich-toast-row {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 0.85rem;
		line-height: 1.4;
	}

	.rich-badge {
		background: rgba(255, 255, 255, 0.25);
		border: 1px solid rgba(255, 255, 255, 0.4);
		padding: 2px 6px;
		border-radius: 4px;
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.05em;
	}

	.rich-toast-actions {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-top: 2px;
	}

	.rich-link {
		color: inherit;
		text-decoration: underline;
		font-size: 0.82rem;
		font-weight: 600;
		cursor: pointer;
		opacity: 0.9;
		transition: opacity 0.2s ease;

		&:hover {
			opacity: 1;
		}
	}

	.rich-action-btn {
		background: rgba(255, 255, 255, 0.15);
		border: 1px solid rgba(255, 255, 255, 0.3);
		color: inherit;
		border-radius: 4px;
		padding: 2px 8px;
		font-size: 0.75rem;
		font-weight: 600;
		cursor: pointer;
		transition: background-color 0.2s ease;

		&:hover {
			background: rgba(255, 255, 255, 0.28);
		}
	}
}
</style>
