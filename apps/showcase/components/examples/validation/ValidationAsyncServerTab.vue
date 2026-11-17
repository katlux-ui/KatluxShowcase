<template lang="pug">
KGrid(direction="column" gap="2rem")
	ShowcaseViewer(title="Debounced Remote Availability Check")
		template(#showcase)
			KGrid(direction="column" gap="1.5rem")
				p.section-hint Simulates an asynchronous server verification call (debounced 450ms). Try typing reserved usernames like #[code admin], #[code root], #[code katlux], or #[code test] to see rejection, or any other name to see instant confirmation.
				.field-wrapper
					label.field-label Check Username Availability
					KTextbox(
						v-model="asyncUsername"
						placeholder="e.g. johndoe, admin, katlux"
						:validation="asyncValidation"
						:validationText="asyncValidationText"
						:loading="asyncStatus === 'checking'"
						showClear
					)
				.async-status-card
					.async-indicator
						span.async-dot(:class="asyncStatus")
						span.async-status-text {{ asyncStatusLabel }}
					.reserved-hint
						span.hint-title Reserved names that trigger server conflict:
						.hint-tags
							span.tag admin
							span.tag root
							span.tag katlux
							span.tag support
							span.tag test
		template(#code)
			CodeBlock
				pre(v-pre).
					// Debounced Async Validation with State Tracking
					const asyncUsername = ref('')
					const asyncValidation = ref&lt;'success' | 'warning' | 'error' | null&gt;(null)
					const asyncValidationText = ref('')
					const isChecking = ref(false)
					let debounceTimer: ReturnType&lt;typeof setTimeout&gt; | null = null

					watch(asyncUsername, (newVal) => {
					  if (debounceTimer) clearTimeout(debounceTimer)
					  if (!newVal.trim()) {
					    isChecking.value = false
					    asyncValidation.value = null
					    asyncValidationText.value = ''
					    return
					  }
					  // Pending status with inline input loader
					  isChecking.value = true
					  asyncValidation.value = 'warning'
					  asyncValidationText.value = 'Checking availability with server...'

					  debounceTimer = setTimeout(async () => {
					    isChecking.value = false
					    const reserved = ['admin', 'root', 'katlux', 'support', 'test']
					    if (reserved.includes(newVal.toLowerCase().trim())) {
					      asyncValidation.value = 'error'
					      asyncValidationText.value = 'Username is already taken'
					    } else {
					      asyncValidation.value = 'success'
					      asyncValidationText.value = `Username "${newVal}" is available!`
					    }
					  }, 450)
					})
</template>

<script lang="ts" setup>
import { ref, watch, onUnmounted } from 'vue'

const asyncUsername = ref('')
const asyncValidation = ref<'success' | 'warning' | 'error' | null>(null)
const asyncValidationText = ref('')
const asyncStatus = ref<'idle' | 'checking' | 'error' | 'success'>('idle')
const asyncStatusLabel = ref('Ready to verify')
let asyncTimer: ReturnType<typeof setTimeout> | null = null

watch(asyncUsername, (newVal) => {
	if (asyncTimer) clearTimeout(asyncTimer)
	const clean = newVal.trim()
	if (!clean) {
		asyncValidation.value = null
		asyncValidationText.value = ''
		asyncStatus.value = 'idle'
		asyncStatusLabel.value = 'Ready to verify'
		return
	}

	asyncStatus.value = 'checking'
	asyncStatusLabel.value = 'Contacting server...'
	asyncValidation.value = 'warning'
	asyncValidationText.value = `Checking availability for "${clean}"...`

	asyncTimer = setTimeout(() => {
		const reserved = ['admin', 'root', 'katlux', 'support', 'test', 'moderator']
		if (reserved.includes(clean.toLowerCase())) {
			asyncStatus.value = 'error'
			asyncStatusLabel.value = 'Conflict detected'
			asyncValidation.value = 'error'
			asyncValidationText.value = 'Username is already taken'
		} else {
			asyncStatus.value = 'success'
			asyncStatusLabel.value = 'Available'
			asyncValidation.value = 'success'
			asyncValidationText.value = `Username "${clean}" is available to register!`
		}
	}, 450)
})

onUnmounted(() => {
	if (asyncTimer) clearTimeout(asyncTimer)
})
</script>

<style lang="scss" scoped>
.section-hint {
	color: var(--font-color-secondary);
	font-size: 0.9rem;
	line-height: 1.5;
	code {
		background-color: var(--neutral-200);
		color: var(--font-color-primary);
		padding: 0.15rem 0.35rem;
		border-radius: var(--border-radius-sm);
		font-size: 0.85em;
	}
}
.field-wrapper {
	display: flex;
	flex-direction: column;
	gap: 0.35rem;
	width: 100%;
}
.field-label {
	font-size: 0.825rem;
	font-weight: 600;
	color: var(--font-color-primary);
}
.async-status-card {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-wrap: wrap;
	gap: 1rem;
	padding: 1rem;
	background: var(--neutral-100);
	border: 1px solid var(--neutral-200);
	border-radius: var(--border-radius-sm);
	.async-indicator {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		.async-dot {
			width: 10px;
			height: 10px;
			border-radius: 50%;
			&.idle { background: var(--neutral-400); }
			&.checking { background: var(--warning-500); animation: pulse 1s infinite alternate; }
			&.success { background: var(--success-500); }
			&.error { background: var(--danger-500); }
		}
		.async-status-text {
			font-size: 0.825rem;
			font-weight: 600;
			color: var(--font-color-primary);
		}
	}
	.reserved-hint {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
		.hint-title { font-size: 0.75rem; color: var(--font-color-secondary); }
		.hint-tags {
			display: flex;
			gap: 0.25rem;
			.tag {
				font-size: 0.7rem;
				font-family: monospace;
				background: var(--neutral-200);
				padding: 0.15rem 0.35rem;
				border-radius: var(--border-radius-sm);
				color: var(--font-color-primary);
			}
		}
	}
}
@keyframes pulse {
	from { opacity: 0.4; }
	to { opacity: 1; }
}
</style>

