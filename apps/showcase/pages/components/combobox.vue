<template lang="pug">
h1 Combobox
p.api-description Use the KCombobox component to allow users to select one or multiple options from a standardized list, with support for searching and remote data providers.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Single Select")
			template(#showcase)
				KCombobox.single-select(label="Example Label" :dataProvider="clientSideDataProvider" labelField="label" v-model="selectedItem" closeOnSelect :placeholder="'Select an item'")
			template(#code)
				CodeBlock
					pre.
						KCombobox(label="Example Label" :dataProvider="provider" labelField="label" v-model="selected" closeOnSelect placeholder="Select")

		ShowcaseViewer(title="Disabled")
			template(#showcase)
				KCombobox(:dataProvider="clientSideDataProvider" labelField="label" v-model="selectedItem" disabled :placeholder="'Select an item'")
			template(#code)
				CodeBlock
					pre.
						KCombobox(:dataProvider="provider" labelField="label" v-model="selected" disabled)

		ShowcaseViewer(title="Multi Select with Search")
			template(#showcase)
				KCombobox.multi-select(:dataProvider="clientSideDataProvider" labelField="label" v-model="selectedItem" maxSelectedDisplay="3" multiSelect searchbox :placeholder="'Select an item'")
			template(#code)
				CodeBlock
					pre.
						KCombobox(:dataProvider="provider" labelField="label" v-model="selectedMultiple" multiSelect searchbox maxSelectedDisplay="3")

		ShowcaseViewer(title="Value Field (Primitive ID Binding)")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					KCombobox(:dataProvider="clientSideDataProvider" labelField="label" valueField="label" v-model="selectedId" closeOnSelect :placeholder="'Select an item'")
					p Selected ID: {{ selectedId }}
			template(#code)
				CodeBlock
					pre.
						KCombobox(:dataProvider="provider" labelField="label" valueField="id" v-model="selectedId" closeOnSelect)

		ShowcaseViewer(title="Virtual Scrolling & Virtual Pagination")
			template(#showcase)
				KGrid(direction="column" gap="1rem")
					p.api-description Demonstrates smooth virtual pagination over a 500-item dataset with a page size of 20. Scrolling down automatically fetches the next page and dynamically virtualizes DOM nodes.
					KCombobox.single-select(
						label="Virtual Paginated Options (500 items)"
						:dataProvider="largePaginatedDataProvider"
						labelField="label"
						valueField="id"
						v-model="selectedVirtualItem"
						searchbox
						searchPlaceholder="Search 500 items..."
						closeOnSelect
						placeholder="Scroll to load more pages..."
					)
					p(v-if="selectedVirtualItem") Selected ID: {{ selectedVirtualItem }}
			template(#code)
				CodeBlock
					pre.
						// DataProvider configured with pageSize 20 and 500 items
						const provider = new CFlatClientDataProvider({ pageSize: 20 })
						provider.setData(Array.from({ length: 500 }, (_, i) => ({
							id: i + 1,
							label: `Option #${i + 1} (${['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'][i % 5]})`
						})))

						KCombobox(
							label="Virtual Paginated Options"
							:dataProvider="provider"
							labelField="label"
							valueField="id"
							v-model="selectedId"
							searchbox
							closeOnSelect
							placeholder="Scroll to load more pages..."
						)

		ShowcaseViewer(title="Zero-Trust Encrypted Options (Client-Side Field Encryption)")
			template(#showcase)
				p.api-description Demonstrates selecting sensitive records from a client data provider where fields like secret API keys and tokens are stored encrypted with AES-GCM in memory. The #[code KCombobox] remains completely encryption-agnostic, receiving decrypted options on the fly.
				KGrid(direction="column" gap="16px")
					DemoCryptoNotice
					.encryption-status-card
						.status-header
							KIcon(iconname="lock" :width="18" :height="18")
							strong Zero-Trust In-Memory Security Console
						.status-badges
							span.badge.badge-encrypted Total Options in Memory: {{ encryptedComboboxItems.length }} (Encrypted)
							span.badge.badge-decrypted Selected Option ID: {{ selectedEncryptedOption ?? 'None' }}
							span.badge.badge-info Algorithm: AES-GCM (Hardware Accelerated)
						.inspector-grid
							.inspector-box
								.inspector-title
									span Inactive Option Memory (from #[code allData])
									span.status-tag.tag-encrypted AES-GCM Ciphertext
								pre.inspector-code(tabindex="0") {{ sampleEncryptedComboboxRow }}
							.inspector-box
								.inspector-title
									span Active Option (Decrypted by Provider for #[code KCombobox])
									span.status-tag.tag-decrypted Decrypted Plaintext
								pre.inspector-code(tabindex="0") {{ sampleDecryptedComboboxRow }}
					KCombobox.single-select(
						label="Select Sensitive API Credential"
						:dataProvider="encryptedComboboxProvider"
						labelField="label"
						valueField="id"
						v-model="selectedEncryptedOption"
						searchbox
						searchPlaceholder="Search credentials..."
						closeOnSelect
						placeholder="Choose encrypted API key..."
					)
					p(v-if="selectedEncryptedOption")
						strong Selected Key ID:
						|  {{ selectedEncryptedOption }}
			template(#code)
				CodeBlock
					pre(v-pre).
						// 1. Initialize data provider with AES-GCM field encryption
						const provider = new CFlatClientDataProvider({
						  idKey: 'id',
						  encryption: {
						    enabled: true,
						    key: () => useAuth().getSessionKey(), // Obtain dynamically per session (never store in runtimeConfig.public)
						    fields: ['label', 'secretToken']
						  }
						})

						// 2. Ingest credentials: allData holds AES-GCM ciphertext in memory
						await provider.setData([
						  { id: 1, label: 'Stripe Production Key', secretToken: 'sk_live_9481948194' },
						  { id: 2, label: 'AWS KMS Master Key', secretToken: 'arn:aws:kms:us-east-1:...' }
						])

						// 3. KCombobox is completely encryption-agnostic
						KCombobox(
						  label="Select Credential"
						  :dataProvider="provider"
						  labelField="label"
						  valueField="id"
						  v-model="selectedId"
						  searchbox
						  closeOnSelect
						)

		ShowcaseViewer(title="Validation States")
			template(#showcase)
				KGrid(direction="column")
					.showcase-validation-controls
						.control-field.state-selector
							label State
							KCombobox(v-model="validState" :dataProvider="validationStatesProvider" labelField="label" valueField="value" placeholder="Select state" closeOnSelect)
						.control-field.message-input
							label message
							KTextbox(v-model="validText" placeholder="Enter validation message")
					KCombobox(:dataProvider="clientSideDataProvider" labelField="label" v-model="selectedVal" :validation="validState" :validationText="validText" placeholder="Validation feedback on combobox")
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KCombobox component using these attributes.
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
									td dataProvider
									td 
										NuxtLink(to="/providers/classes/ADataProvider") ADataProvider
									td -
									td Required. The data provider instance to fetch options
								tr
									td labelField
									td string
									td -
									td Required. The field name to use for displaying the option label
								tr
									td modelValue (v-model)
									td any
									td null
									td Binding value for the selected item(s). Can be a primitive if valueField is set.
								tr
									td valueField
									td string
									td null
									td Optional. If set, v-model will bind to this field instead of the whole object.
								tr
									td closeOnSelect
									td boolean
									td false
									td Closes the dropdown when an item is selected
								tr
									td disabled
									td boolean
									td false
									td Disables the combobox
								tr
									td multiSelect
									td boolean
									td false
									td Enables multiple selection
								tr
									td maxSelectedDisplay
									td number | string | boolean
									td false
									td Maximum number of selected items to display as badges before summarizing
								tr
									td placeholder
									td string
									td 'select'
									td Placeholder text when no item is selected
								tr
									td searchbox
									td boolean
									td false
									td Enables a search input to filter options
								tr
									td searchPlaceholder
									td string
									td 'Search...'
									td Placeholder for the search input
								tr
									td searchtext (v-model:searchtext)
									td string
									td ''
									td Live search input text with two-way binding
								tr
									td fullWidth
									td boolean
									td true
									td Whether the dropdown should match at least the anchor width
								tr
									td teleportTo
									td string
									td undefined
									td Target element for dropdown teleportation
								tr
									td isOptionsOpen (v-model:isOptionsOpen)
									td boolean
									td undefined
									td Controls dropdown visibility externally
								tr
									td validation
									td 'success' | 'warning' | 'error' | null
									td null
									td Semantic validation state.
								tr
									td validationText
									td string
									td ''
									td message to display below the combobox.
								tr
									td virtualScroll
									td boolean
									td true
									td Enables virtual DOM windowing and virtual pagination on scroll
								tr
									td itemHeight
									td number
									td 40
									td Fixed height in pixels for each option item during virtual scrolling
								tr
									td buffer
									td number
									td 5
									td Number of extra items rendered outside visible viewport for smooth scrolling
								tr
									td visibleFields
									td Array&lt;String&gt; | null
									td null
									td Fields to display in the dropdown list
					KPanel
						template(#header) Events
						p.api-description Listen to these events emitted by the KCombobox component.
						table.api-table
							thead
								tr
									th Name
									th Payload
									th Description
							tbody
								tr
									td update:modelValue
									td ComboboxItem | ComboboxItem[] | null
									td Fired when an item is selected or deselected
								tr
									td update:isOptionsOpen
									td boolean
									td Fired when the options dropdown opens or closes
								tr
									td update:searchtext
									td string
									td Fired when the search input text changes (for v-model:searchtext)
								tr
									td update:scrollState
									td { loadedCount: number; hasMore: boolean; lastAppendedPage: number; totalCount: number }
									td Fired when virtual scroll pagination state updates
</template>

<script lang="ts" setup>
	import { ref, onMounted } from 'vue'
	import { CFlatClientDataProvider } from '@katlux/providers'
	import { useDemoCrypto } from '~/composables/useDemoCrypto'
	const { getClientKey } = useDemoCrypto()
	const items = [
		{ label: 'Apple' },
		{ label: 'Banana' },
		{ label: 'Cherry' },
		{ label: 'Date' },
		{ label: 'Elderberry' },
		{ label: 'Fig' },
		{ label: 'Grape' },
		{ label: 'Honeydew' },
		{ label: 'Kiwi' },
		{ label: 'Lemon' },
	]
	const clientSideDataProvider = new CFlatClientDataProvider()
	clientSideDataProvider.setData(items)

	const selectedItem = ref(items[2])
	const selectedId = ref('Cherry')

	const validState = ref<'success' | 'warning' | 'error' | null>(null)
	const validText = ref('Please select an item')
	const selectedVal = ref(null)

	const validationStatesProvider = new CFlatClientDataProvider()
	validationStatesProvider.setData([
		{ label: 'None', value: null },
		{ label: 'Success', value: 'success' },
		{ label: 'Warning', value: 'warning' },
		{ label: 'Error', value: 'error' }
	])

	const largeItems = Array.from({ length: 500 }, (_, i) => ({
		id: i + 1,
		label: `Option #${i + 1} (${['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'][i % 5]})`
	}))
	const largePaginatedDataProvider = new CFlatClientDataProvider({ pageSize: 20 })
	largePaginatedDataProvider.setData(largeItems)
	const selectedVirtualItem = ref<number | string | null>(null)

	// Encrypted Combobox DataProvider
	const encryptedComboboxItems = [
		{ id: 1, label: 'Stripe Production Secret Key', secretToken: 'demo_stripe_placeholder_9481948194a8f902', environment: 'Production' },
		{ id: 2, label: 'AWS KMS Master Encryption Key', secretToken: 'arn:aws:kms:us-east-1:012345678901:key/demo-vault', environment: 'Cloud Vault' },
		{ id: 3, label: 'GitHub Organization Deployment Token', secretToken: 'demo_gh_placeholder_7x90KLPqwerTYUIOP', environment: 'CI/CD Pipeline' },
		{ id: 4, label: 'Database Replication Passphrase', secretToken: 'pg_sec_cluster_991823_prod_ro', environment: 'Database Tier' },
		{ id: 5, label: 'OAuth2 Client Secret (Single Sign-On)', secretToken: 'sec_oauth_client_48123984028', environment: 'Identity & Access' }
	]

	const encryptedComboboxProvider = new CFlatClientDataProvider({
		idKey: 'id',
		pageSize: 20,
		encryption: {
			enabled: true,
			key: () => getClientKey(),
			fields: ['secretToken', 'label']
		}
	})

	const selectedEncryptedOption = ref<number | string | null>(1)
	const sampleEncryptedComboboxRow = ref('Encrypting in-memory options...')
	const sampleDecryptedComboboxRow = ref('Decrypting selected option...')

	const syncComboboxEncryptionInspector = () => {
		const inactive = encryptedComboboxProvider.allData?.[1]
		if (inactive) {
			sampleEncryptedComboboxRow.value = JSON.stringify({
				id: inactive.id,
				label: inactive.label,
				secretToken: inactive.secretToken,
				environment: inactive.environment
			}, null, 2)
		}
		const active = encryptedComboboxProvider.pageData?.[0]
		if (active) {
			sampleDecryptedComboboxRow.value = JSON.stringify({
				id: active.id,
				label: active.label,
				secretToken: active.secretToken,
				environment: active.environment
			}, null, 2)
		}
	}

	encryptedComboboxProvider.subscribe(() => {
		syncComboboxEncryptionInspector()
	})

	onMounted(async () => {
		await encryptedComboboxProvider.setData(encryptedComboboxItems)
		syncComboboxEncryptionInspector()
	})
</script>

<style lang="scss">
	.single-select {
		width: 500px;
	}
	.multi-select {
		width: 500px;
	}

	.encryption-status-card {
		background: var(--surface-card, #ffffff);
		border: 1px solid var(--border-color-default, #e2e8f0);
		border-radius: var(--border-radius-lg, 12px);
		padding: 16px 20px;
		margin-bottom: 8px;
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
	}
	.status-header {
		display: flex;
		align-items: center;
		gap: 8px;
		color: var(--font-color-primary, #0f172a);
		font-size: 15px;
	}
	.status-badges {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 12px 0 16px;
	}
	.badge {
		padding: 4px 10px;
		border-radius: 9999px;
		font-size: 12px;
		font-weight: 600;
		&.badge-encrypted {
			background: var(--error-color-light);
			color: var(--red-900);
			border: 1px solid var(--red-300);
		}
		&.badge-decrypted {
			background: var(--success-color-light);
			color: var(--green-900);
			border: 1px solid var(--green-300);
		}
		&.badge-info {
			background: var(--info-color-light);
			color: var(--blue-900);
			border: 1px solid var(--blue-300);
		}
	}
	.inspector-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
		gap: 16px;
	}
	.inspector-box {
		background: #0f172a;
		border: 1px solid #1e293b;
		border-radius: 8px;
		padding: 12px 14px;
	}
	.inspector-title {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 11px;
		font-weight: 600;
		color: #94a3b8;
		margin-bottom: 8px;
		code {
			background: #1e293b;
			color: #38bdf8;
			padding: 1px 4px;
			border-radius: 4px;
		}
	}
	.status-tag {
		font-size: 10px;
		font-weight: 700;
		padding: 2px 6px;
		border-radius: 4px;
		text-transform: uppercase;
		letter-spacing: 0.5px;
		&.tag-encrypted {
			background: #7f1d1d;
			color: #fca5a5;
		}
		&.tag-decrypted {
			background: #064e3b;
			color: #6ee7b7;
		}
	}
	.inspector-code {
		margin: 0;
		font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
		font-size: 11px;
		line-height: 1.45;
		background: #090d16 !important;
		color: #f1f5f9 !important;
		border: 1px solid #1e293b;
		border-radius: 6px;
		padding: 10px 12px;
		max-height: 160px;
		overflow-y: auto;
		white-space: pre-wrap;
		word-break: break-all;
	}
</style>
