<template lang="pug">
h1 Key Pinning &amp; Key Storage
p.api-description Trust-On-First-Use (TOFU) key pinning and persistent storage adapters for zero-trust architectures, safeguarding cryptographic exchanges against Man-in-the-Middle (MITM) and unauthorized public key substitution attacks.

p
	NuxtLink(to="/providers/classes/CKeyManager") 🔑 CKeyManager
	|  · 
	NuxtLink(to="/providers/classes/CWebCryptoEncryptionProvider") 🔒 CWebCryptoEncryptionProvider
	|  · 
	NuxtLink(to="/providers/request/encryption") 🛡️ Encryption Overview

KTabs
	KTabItem(title="Interactive Demo" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="1.5rem")
					KPanel
						template(#header) TOFU &amp; Key Pinning Architecture
						p
							| Public key pinning establishes a cryptographic anchor for external peer services, remote tenants, or server signing identities.
							| Under the #[strong Trust-On-First-Use (TOFU)] pattern, the first observed public key for an entity is hashed into a SHA-256 fingerprint and committed to storage.
							| Subsequent key exchanges are strictly matched against this stored fingerprint via atomic compare-and-set semantics.
						p
							| The #[strong @katlux/providers] toolkit ships with three specialized storage adapters:
						ul.architecture-list
							li #[strong CMemoryKeyPinningStore]: Fast, ephemeral storage ideal for server runtimes, worker pools, and automated unit testing.
							li #[strong CLocalStorageKeyPinningStore]: Browser storage namespaced under #[code katlux:pin:&lt;namespace&gt;:&lt;entityId&gt;], hardened with per-key CAS mutex serialization (and #[code navigator.locks] when available), fail-closed corruption guards, and strict read-after-write verification.
							li #[strong CIndexedDBKeyPinningStore]: High-capacity, transactionally safe browser storage backed by #[code KatluxIndexedDB].

					KPanel
						template(#header) Live Key Pinning Sandbox
						KGrid(direction="column" gap="1rem")
							KGrid(:columns="2" gap="1rem")
								KTextbox(v-model="entityId" label="Entity / Service Identifier")
								KCombobox(v-model="selectedStoreType" :dataProvider="storeTypeProvider" labelField="label" valueField="value" label="Storage Adapter")

							KGrid(align="center" gap="0.75rem")
								KButton(@click="handlePinKey" type="primary" :disabled="isPinned") 📌 Pin New Key (TOFU)
								KButton(@click="handleVerifyKey" type="default" :disabled="!isPinned") 🔍 Verify Current Key
								KButton(@click="handleSimulateMitm" type="default" :disabled="!isPinned") ⚠️ Simulate MITM Attack
								KButton(@click="handleResetPin" type="default" :disabled="!isPinned") 🗑️ Clear Pin

							KPanel(v-if="auditStatus")
								template(#header) Security Status: {{ auditStatus.status }}
								div(:class="['status-banner', auditStatus.type]")
									p.status-message {{ auditStatus.message }}
									p.status-timestamp Timestamp: {{ auditStatus.timestamp }}

							KPanel(v-if="currentPin")
								template(#header) Active Pinned Record ({{ entityId }})
								.pin-details
									.pin-row
										span.pin-label Entity ID:
										span.pin-value {{ currentPin.entityId }}
									.pin-row
										span.pin-label SHA-256 Fingerprint:
										code.pin-code {{ currentPin.fingerprint }}
									.pin-row
										span.pin-label Pinned Date:
										span.pin-value {{ new Date(currentPin.pinnedAt).toLocaleString() }}
									.pin-row(v-if="currentPin.publicKeyPem")
										span.pin-label Public Key (SPKI Preview):
										pre.pin-pre {{ currentPin.publicKeyPem.slice(0, 120) }}...

							KPanel(v-if="auditLogs.length > 0")
								template(#header) Audit Trail
								ul.audit-log-list
									li(v-for="(log, i) in auditLogs" :key="i" :class="log.type")
										span.log-time {{ log.time }}
										span.log-action {{ log.action }}
										span.log-detail {{ log.detail }}
			template(#code)
				CodeBlock(lang="typescript")
					pre.
						import {
						    CMemoryKeyPinningStore,
						    CLocalStorageKeyPinningStore,
						    CIndexedDBKeyPinningStore,
						    CKeyManager
						} from '@katlux/providers'

						// 1. Initialize a persistent or memory pinning store
						const pinStore = new CLocalStorageKeyPinningStore('auth-service')

						// 2. Generate or obtain remote public key
						const keyPair = await CKeyManager.generateRSAKeyPair(2048)
						const spkiPem = await CKeyManager.exportPublicKeyToPEM(keyPair.publicKey)
						const fingerprint = await CKeyManager.getKeyFingerprint(keyPair.publicKey)

						// 3. Trust-On-First-Use (TOFU) Pinning: expectedFingerprint is null
						const entityId = 'auth.tenant.production'
						const initialPin = {
						    entityId,
						    fingerprint,
						    pinnedAt: Date.now(),
						    attestationSequence: 0
						}
						const success = await pinStore.compareAndSet(entityId, null, initialPin)

						// 4. Secure Verification on subsequent requests
						const storedPin = await pinStore.get(entityId)
						if (!storedPin || storedPin.fingerprint !== incomingFingerprint) {
						    throw new Error('MITM Attack Detected! Public key does not match pinned fingerprint.')
						}

	KTabItem(title="API Reference")
		ShowcaseViewer
			template(#showcase)
				KPanel
					template(#header) IKeyPinningStore Interface
					p Standard contract implemented by all key storage adapters:
					pre.code-preview {{ apiInterfaceCode }}
</template>

<script lang="ts" setup>
import { ref, onMounted, watch } from 'vue'

const apiInterfaceCode = `interface IKeyPin {
    entityId: string
    fingerprint: string
    pinnedAt: number
    attestationSequence: number
}

interface IKeyPinningStore {
    get(entityId: string): Promise<IKeyPin | null>
    compareAndSet(
        entityId: string,
        expectedFingerprint: string | null,
        next: IKeyPin
    ): Promise<boolean>
    delete(entityId: string): Promise<void>
    clear(): Promise<void>
}`

interface IKeyPinRecord {
	entityId: string
	fingerprint: string
	publicKeyPem?: string
	pinnedAt: number
	attestationSequence: number
	metadata?: Record<string, any>
}

interface IAuditLog {
	time: string
	action: string
	detail: string
	type: 'info' | 'success' | 'danger'
}

interface IAuditStatus {
	status: string
	message: string
	timestamp: string
	type: 'status-success' | 'status-danger' | 'status-warning'
}

const entityId = ref('tenant-service-01')
const selectedStoreType = ref('memory')

const storeTypeProvider = new CFlatClientDataProvider()
storeTypeProvider.setData([
	{ label: 'In-Memory Store (CMemoryKeyPinningStore)', value: 'memory' },
	{ label: 'LocalStorage Store (CLocalStorageKeyPinningStore)', value: 'localstorage' },
	{ label: 'IndexedDB Store (CIndexedDBKeyPinningStore)', value: 'indexeddb' }
])

const isPinned = ref(false)
const currentPin = ref<IKeyPinRecord | null>(null)
const auditStatus = ref<IAuditStatus | null>(null)
const auditLogs = ref<IAuditLog[]>([])

let activeStore: any = null
const memoryStore = new CMemoryKeyPinningStore()

function getStoreInstance() {
	if (selectedStoreType.value === 'localstorage' && typeof window !== 'undefined') {
		return new CLocalStorageKeyPinningStore('showcase')
	}
	if (selectedStoreType.value === 'indexeddb' && typeof window !== 'undefined') {
		return new CIndexedDBKeyPinningStore('showcase_pins')
	}
	return memoryStore
}

async function refreshPinState() {
	activeStore = getStoreInstance()
	const pin = await activeStore.get(entityId.value)
	currentPin.value = pin
	isPinned.value = Boolean(pin)
}

function addLog(action: string, detail: string, type: 'info' | 'success' | 'danger' = 'info') {
	auditLogs.value.unshift({
		time: new Date().toLocaleTimeString(),
		action,
		detail,
		type
	})
	if (auditLogs.value.length > 8) {
		auditLogs.value.pop()
	}
}

async function computeFingerprint(key: CryptoKey): Promise<string> {
	return CKeyManager.getKeyFingerprint(key)
}

async function handlePinKey() {
	try {
		activeStore = getStoreInstance()
		// Generate demo RSA key pair and fingerprint
		const keyPair = await CKeyManager.generateRSAKeyPair(2048)
		const pem = await CKeyManager.exportPublicKeyToPEM(keyPair.publicKey)
		const fingerprint = await computeFingerprint(keyPair.publicKey)

		const newPin: IKeyPinRecord = {
			entityId: entityId.value,
			fingerprint,
			publicKeyPem: pem,
			pinnedAt: Date.now(),
			attestationSequence: 0
		}

		const success = await activeStore.compareAndSet(entityId.value, null, newPin)
		if (success) {
			currentPin.value = newPin
			isPinned.value = true
			auditStatus.value = {
				status: 'TOFU_PIN_COMMITTED',
				message: `Trusted key pinned for entity "${entityId.value}". Fingerprint: ${fingerprint.slice(0, 16)}...`,
				timestamp: new Date().toLocaleTimeString(),
				type: 'status-success'
			}
			addLog('PIN_CREATED', `TOFU pin saved with SHA-256 fingerprint: ${fingerprint.slice(0, 16)}...`, 'success')
		} else {
			auditStatus.value = {
				status: 'PIN_CONFLICT',
				message: 'Entity already has a pinned key in this storage adapter.',
				timestamp: new Date().toLocaleTimeString(),
				type: 'status-warning'
			}
			addLog('PIN_FAILED', 'compareAndSet rejected because a pin already exists.', 'danger')
		}
	} catch (err: any) {
		addLog('ERROR', err.message || 'Key pinning failed', 'danger')
	}
}

async function handleVerifyKey() {
	if (!currentPin.value) return
	activeStore = getStoreInstance()
	const pin = await activeStore.get(entityId.value)

	if (pin && pin.fingerprint === currentPin.value.fingerprint) {
		auditStatus.value = {
			status: 'PIN_VERIFIED',
			message: `Integrity check passed: Public key matches pinned fingerprint for "${entityId.value}".`,
			timestamp: new Date().toLocaleTimeString(),
			type: 'status-success'
		}
		addLog('VERIFY_SUCCESS', 'SHA-256 fingerprint validated against pinned storage record.', 'success')
	} else {
		auditStatus.value = {
			status: 'PIN_MISMATCH',
			message: 'Verification failed: Presented key does not match pinned fingerprint!',
			timestamp: new Date().toLocaleTimeString(),
			type: 'status-danger'
		}
		addLog('VERIFY_FAILED', 'Fingerprint mismatch detected!', 'danger')
	}
}

async function handleSimulateMitm() {
	try {
		// Generate rogue attacker key pair
		const roguePair = await CKeyManager.generateRSAKeyPair(2048)
		const rogueFingerprint = await computeFingerprint(roguePair.publicKey)
		const roguePem = await CKeyManager.exportPublicKeyToPEM(roguePair.publicKey)

		activeStore = getStoreInstance()
		const storedPin = await activeStore.get(entityId.value)

		// Attacker attempts unauthorized overwrite without knowing expected fingerprint
		const forgedPin: IKeyPinRecord = {
			entityId: entityId.value,
			fingerprint: rogueFingerprint,
			publicKeyPem: roguePem,
			pinnedAt: Date.now(),
			attestationSequence: 1
		}

		// Attacker tries blind CAS with null or bad fingerprint
		const swapSucceeded = await activeStore.compareAndSet(entityId.value, 'bad-predecessor-hash', forgedPin)

		if (!swapSucceeded && storedPin && storedPin.fingerprint !== rogueFingerprint) {
			auditStatus.value = {
				status: 'MITM_ATTACK_DETECTED',
				message: `SECURITY ALERT: Rogue public key rejected! Pinned fingerprint (${storedPin.fingerprint.slice(0, 16)}...) != Attacker key (${rogueFingerprint.slice(0, 16)}...). Connection aborted.`,
				timestamp: new Date().toLocaleTimeString(),
				type: 'status-danger'
			}
			addLog('MITM_PREVENTED', `Rejected forged key (${rogueFingerprint.slice(0, 16)}...). Atomic CAS protected entity pin.`, 'danger')
		}
	} catch (err: any) {
		addLog('MITM_SIMULATION_ERROR', err.message, 'danger')
	}
}

async function handleResetPin() {
	activeStore = getStoreInstance()
	await activeStore.delete(entityId.value)
	currentPin.value = null
	isPinned.value = false
	auditStatus.value = {
		status: 'PIN_CLEARED',
		message: `Pin for entity "${entityId.value}" has been deleted. Ready for fresh TOFU registration.`,
		timestamp: new Date().toLocaleTimeString(),
		type: 'status-warning'
	}
	addLog('PIN_CLEARED', `Removed pin for ${entityId.value}.`, 'info')
}

watch(selectedStoreType, refreshPinState)
watch(entityId, refreshPinState)

onMounted(refreshPinState)
</script>

<style lang="scss" scoped>
.architecture-list {
	margin-top: var(--spacing-sm, 0.5rem);
	padding-left: 1.25rem;

	li {
		margin-bottom: var(--spacing-xs, 0.25rem);
	}
}

.status-banner {
	padding: var(--spacing-sm, 0.75rem) var(--spacing-md, 1rem);
	border-radius: var(--border-radius-md, 6px);
	display: flex;
	flex-direction: column;
	gap: 0.25rem;

	&.status-success {
		background: rgba(16, 185, 129, 0.1);
		border-left: 4px solid var(--k-color-success, #10b981);
		color: var(--k-color-success, #10b981);
	}

	&.status-danger {
		background: rgba(239, 68, 68, 0.1);
		border-left: 4px solid var(--k-color-error, #ef4444);
		color: var(--k-color-error, #ef4444);
	}

	&.status-warning {
		background: rgba(245, 158, 11, 0.1);
		border-left: 4px solid var(--k-color-warning, #f59e0b);
		color: var(--k-color-warning, #f59e0b);
	}

	.status-message {
		font-weight: 600;
		margin: 0;
	}

	.status-timestamp {
		font-size: 0.8rem;
		opacity: 0.8;
		margin: 0;
	}
}

.pin-details {
	display: flex;
	flex-direction: column;
	gap: 0.5rem;

	.pin-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.9rem;

		.pin-label {
			font-weight: 600;
			min-width: 140px;
			color: var(--text-color-secondary, #6b7280);
		}

		.pin-value {
			color: var(--text-color, #1f2937);
		}

		.pin-code {
			background: var(--surface-secondary, #f3f4f6);
			padding: 2px 6px;
			border-radius: 4px;
			font-family: monospace;
			font-size: 0.85rem;
		}

		.pin-pre {
			background: var(--surface-secondary, #f3f4f6);
			padding: 4px 8px;
			border-radius: 4px;
			font-family: monospace;
			font-size: 0.8rem;
			margin: 0;
			overflow-x: auto;
		}
	}
}

.audit-log-list {
	list-style: none;
	padding: 0;
	margin: 0;
	display: flex;
	flex-direction: column;
	gap: 0.35rem;

	li {
		font-size: 0.85rem;
		padding: 4px 8px;
		border-radius: 4px;
		display: flex;
		gap: 0.75rem;
		font-family: monospace;

		.log-time {
			opacity: 0.6;
		}

		.log-action {
			font-weight: bold;
		}

		.log-detail {
			flex: 1;
		}

		&.info {
			background: rgba(59, 130, 246, 0.08);
			color: #3b82f6;
		}

		&.success {
			background: rgba(16, 185, 129, 0.08);
			color: #10b981;
		}

		&.danger {
			background: rgba(239, 68, 68, 0.08);
			color: #ef4444;
		}
	}
}

.code-preview {
	background: var(--surface-secondary, #1f2937);
	color: var(--text-color-light, #f9fafb);
	padding: 1rem;
	border-radius: var(--border-radius-md, 6px);
	overflow-x: auto;
	font-size: 0.85rem;
}
</style>
