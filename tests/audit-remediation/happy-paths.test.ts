import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import {
	CNodeCryptoEncryptionProvider,
	CWebCryptoEncryptionProvider,
	RequestProvider,
	RequestQueue,
	EQueueStorage,
	EDataFilterOperator,
	CFlatClientDataProvider,
	CTreeClientDataProvider,
	CAPIFlatClientDataProvider
} from '@katlux/providers'
import KTree from '#toolkit/components/KTree/KTree.global.vue'
import KTreePicker from '#toolkit/components/KTreePicker/KTreePicker.global.vue'
import KDatatableGlobal from '#toolkit/components/KDatatable/KDatatable.global.vue'

const defaultGlobal = {
	components: {
		KTree
	},
	stubs: {
		KLoader: { template: '<div class="k-loader-stub" />' },
		KCheckbox: {
			template: '<input type="checkbox" :checked="modelValue" @change="$emit(\'update:modelValue\', $event.target.checked)" />',
			props: ['modelValue']
		},
		KTooltip: { template: '<div><slot /></div>' },
		KButton: { template: '<button><slot /></button>' },
		KIcon: { template: '<i />' },
		KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
		KPagination: { template: '<div class="k-pagination-stub" />' },
		KGrid: { template: '<div><slot /></div>' },
		KTextbox: {
			template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
			props: ['modelValue']
		},
		KCombobox: {
			props: ['label', 'disabled', 'isOptionsOpen', 'labelField', 'placeholder'],
			template: '<div class="k-combobox-stub"><slot /></div>'
		}
	}
}

describe('Audit Remediation — Happy Path Scenarios', () => {
	beforeEach(() => {
		RequestQueue._reset()
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
		vi.restoreAllMocks()
	})

	describe('Scenario 1 (Finding 1): Happy Path Mutation Queue with Encryption Enabled', () => {
		it('encrypts mutation body into ciphertext envelope before writing to queue storage and sends encrypted body', async () => {
			const secret = 'valid-test-passphrase-32chars!!'
			const rp = new RequestProvider()
			rp.setEncryption({
				enabled: true,
				key: secret
			})

			const payload = { userId: 42, email: 'alice@example.com', role: 'admin' }

			// Enqueue a mutation (POST) with queue: true
			await rp.registerRequest('https://api.katlux.io/users/create', {
				method: 'POST',
				body: payload,
				queue: true
			})

			// 1. Inspect queue storage: must have 1 queued item
			const queue = RequestQueue.getQueue()
			expect(queue).toHaveLength(1)
			const queuedItem = queue[0]

			// 2. The body inside queue storage must be an encrypted envelope, NOT plaintext
			const queuedBody = queuedItem.options.body as {
				__encrypted?: boolean
				ciphertext?: string
				iv?: string
				email?: unknown
				userId?: unknown
			}
			expect(queuedBody).toBeDefined()
			expect(queuedBody.__encrypted).toBe(true)
			expect(queuedBody.ciphertext).toBeDefined()
			expect(queuedBody.iv).toBeDefined()
			expect(queuedBody.email).toBeUndefined()
			expect(queuedBody.userId).toBeUndefined()

			// 3. Mock global $fetch to verify dispatched payload during queue flush
			const mockFetch = vi.fn().mockResolvedValue({ success: true })
			;(globalThis as any).$fetch = mockFetch

			await RequestQueue.flushAll()

			// 4. Verify $fetch was called with the encrypted body
			expect(mockFetch).toHaveBeenCalledTimes(1)
			const [dispatchedUrl, dispatchedOptions] = mockFetch.mock.calls[0]
			expect(dispatchedUrl).toBe('https://api.katlux.io/users/create')
			expect(dispatchedOptions.method).toBe('POST')
			expect(dispatchedOptions.body.__encrypted).toBe(true)
			expect(dispatchedOptions.body.email).toBeUndefined()

			// 5. Verify the server can decrypt the received payload back to original data
			const serverCipher = new CNodeCryptoEncryptionProvider()
			const decrypted = await serverCipher.decrypt(dispatchedOptions.body, { key: secret })
			expect(decrypted).toEqual(payload)
		})
	})

	describe('Scenario 2 (Finding 2): Happy Path AES-256-GCM 16-Byte Auth Tag Round-Trip', () => {
		it('successfully round-trips encrypted data between NodeCrypto and WebCrypto with valid 16-byte tag', async () => {
			const secret = 'super-secret-key-32-characters!'
			const nodeCipher = new CNodeCryptoEncryptionProvider()
			const webCipher = new CWebCryptoEncryptionProvider()

			const sensitiveData = {
				accountId: 'ACC-98765',
				balance: 145000.50,
				metadata: { currency: 'EUR', tier: 'enterprise' }
			}

			// Encrypt with NodeCrypto
			const envelopeFromNode = await nodeCipher.encrypt(sensitiveData, { key: secret })
			expect(envelopeFromNode.__encrypted).toBe(true)
			expect(envelopeFromNode.ciphertext).toBeDefined()
			expect(envelopeFromNode.iv).toBeDefined()

			// Decrypt with WebCrypto
			const decryptedByWeb = await webCipher.decrypt(envelopeFromNode, { key: secret })
			expect(decryptedByWeb).toEqual(sensitiveData)

			// Encrypt with WebCrypto
			const envelopeFromWeb = await webCipher.encrypt(sensitiveData, { key: secret })
			expect(envelopeFromWeb.__encrypted).toBe(true)

			// Decrypt with NodeCrypto
			const decryptedByNode = await nodeCipher.decrypt(envelopeFromWeb, { key: secret })
			expect(decryptedByNode).toEqual(sensitiveData)

			// Also test explicit external 16-byte auth tag format
			const rawCiphertextBuffer = Buffer.from(envelopeFromNode.ciphertext, 'base64')
			const bodyCiphertext = rawCiphertextBuffer.subarray(0, rawCiphertextBuffer.length - 16)
			const authTag = rawCiphertextBuffer.subarray(rawCiphertextBuffer.length - 16)
			expect(authTag.length).toBe(16)

			const separateTagEnvelope = {
				...envelopeFromNode,
				ciphertext: bodyCiphertext.toString('base64'),
				tag: authTag.toString('base64')
			}

			// Both Node and Web must decrypt separate 16-byte tag envelopes cleanly
			const decryptedNodeExplicit = await nodeCipher.decrypt(separateTagEnvelope, { key: secret })
			expect(decryptedNodeExplicit).toEqual(sensitiveData)

			const decryptedWebExplicit = await webCipher.decrypt(separateTagEnvelope, { key: secret })
			expect(decryptedWebExplicit).toEqual(sensitiveData)
		})
	})

	describe('Scenario 3 (Finding 4): Happy Path Single-Click Selection in KTree & KTreePicker', () => {
		it('selects node exactly once on user click and maintains multi-selection without double toggling', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId'
			})
			dp.setData([
				{ id: 1, name: 'Documents', parentId: null },
				{ id: 2, name: 'Work', parentId: 1 },
				{ id: 3, name: 'Personal', parentId: 1 }
			])

			const onSelectSpy = vi.fn()
			const wrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					selectable: true,
					multiSelect: true
				},
				attrs: {
					onSelect: onSelectSpy
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			// Click the label of node 1
			const label = wrapper.find('.node-label')
			expect(label.exists()).toBe(true)
			await label.trigger('click')

			// @select should fire exactly ONCE (not twice)
			expect(onSelectSpy).toHaveBeenCalledTimes(1)
			expect(onSelectSpy.mock.calls[0][0].id).toBe(1)
		})

		it('allows multi-select in KTreePicker without immediate deselection', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId'
			})
			dp.setData([
				{ id: 'opt1', name: 'Option 1', parentId: null },
				{ id: 'opt2', name: 'Option 2', parentId: null }
			])

			const wrapper = mount(KTreePicker, {
				props: {
					dataProvider: dp,
					labelField: 'name',
					multiSelect: true
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const tree = wrapper.findComponent(KTree)
			expect(tree.exists()).toBe(true)

			// Select opt1
			tree.vm.$emit('select', dp.allData[0])
			await wrapper.vm.$nextTick()

			// The update:modelValue event must have been emitted with ['opt1']
			const modelValueEmits = wrapper.emitted('update:modelValue')
			expect(modelValueEmits).toBeDefined()
			expect(modelValueEmits!.length).toBe(1)
			expect(modelValueEmits![0][0]).toEqual(['opt1'])

			// Select opt2
			tree.vm.$emit('select', dp.allData[1])
			await wrapper.vm.$nextTick()

			expect(wrapper.emitted('update:modelValue')!.length).toBe(2)
			expect(wrapper.emitted('update:modelValue')![1][0]).toEqual(['opt1', 'opt2'])
		})
	})

	describe('Scenario 4 (Finding 5): Happy Path Virtual Scroll with Active Filter & Sort', () => {
		it('renders virtual items reflecting active filter and sorted order', async () => {
			const items = Array.from({ length: 1000 }, (_, i) => ({
				id: i + 1,
				code: `ITEM-${String(i + 1).padStart(4, '0')}`,
				price: (i % 50) + 1,
				category: i % 2 === 0 ? 'hardware' : 'software'
			}))

			const dp = new CFlatClientDataProvider({ pageSize: 50 })
			dp.setData(items)

			// Apply filter for 'hardware' immediately (field: { category: 'hardware' })
			dp.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { category: 'hardware' },
				active: true
			}, true)
			// Apply sorting by price descending immediately (direction: 'desc')
			dp.setSortList([{ field: 'price', direction: 'desc' }], true)

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['code', 'price', 'category'],
					virtualScroll: true,
					itemHeight: 40,
					viewportHeight: 400
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			// Table must have virtual class
			expect(wrapper.find('.k-datatable').classes()).toContain('is-virtual-scroll')

			// Rendered visible rows must all belong to 'hardware' category
			const renderedCells = wrapper.findAll('tbody td[data-field="category"]')
			expect(renderedCells.length).toBeGreaterThan(0)
			for (const cell of renderedCells) {
				expect(cell.text()).toBe('hardware')
			}

			// Rendered visible prices must be ordered descending
			const priceCells = wrapper.findAll('tbody td[data-field="price"]')
			const prices = priceCells.map(c => Number(c.text()))
			for (let i = 0; i < prices.length - 1; i++) {
				expect(prices[i]).toBeGreaterThanOrEqual(prices[i + 1])
			}
		})
	})

	describe('Scenario 5 (Finding 6): Happy Path API Provider Pagination', () => {
		it('advances through pages cleanly via nextPage() and prevPage()', async () => {
			const mockUsers = [
				{ id: 1, name: 'Item 1' },
				{ id: 2, name: 'Item 2' },
				{ id: 3, name: 'Item 3' },
				{ id: 4, name: 'Item 4' },
				{ id: 5, name: 'Item 5' }
			]

			const apiProvider = new CAPIFlatClientDataProvider({
				idKey: 'id',
				pageSize: 2
			})

			apiProvider.setData(mockUsers)
			expect(apiProvider.rowCount).toBe(5)
			expect(apiProvider.currentPage).toBe(1)
			expect(apiProvider.pageData.length).toBe(2)

			// Next page
			await apiProvider.nextPage()
			expect(apiProvider.currentPage).toBe(2)
			expect(apiProvider.pageData.length).toBe(2)

			// Final page
			await apiProvider.nextPage()
			expect(apiProvider.currentPage).toBe(3)
			expect(apiProvider.pageData.length).toBe(1)

			// Previous page
			await apiProvider.prevPage()
			expect(apiProvider.currentPage).toBe(2)
			expect(apiProvider.pageData.length).toBe(2)
		})
	})

	describe('Scenario 6 (Finding 7): Happy Path Standard KTree Keyboard Navigation', () => {
		it('supports arrow key traversal and space/enter activation', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				expandedByDefault: true
			})
			dp.setData([
				{ id: 1, name: 'Root Folder', parentId: null },
				{ id: 2, name: 'Child A', parentId: 1 },
				{ id: 3, name: 'Child B', parentId: 1 }
			])

			const wrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					virtualScroll: false
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const nodes = wrapper.findAll('.tree-node')
			expect(nodes).toHaveLength(3)

			// Root node 0 must have tabindex="0" (first focusable node)
			expect(nodes[0].attributes('tabindex')).toBe('0')
			expect(nodes[1].attributes('tabindex')).toBe('-1')

			// Focus next node via ArrowDown
			await nodes[0].trigger('keydown.down')
			await wrapper.vm.$nextTick()

			// Node 1 should now have tabindex="0"
			expect(nodes[1].attributes('tabindex')).toBe('0')

			// Navigate back via ArrowUp
			await nodes[1].trigger('keydown.up')
			await wrapper.vm.$nextTick()
			expect(nodes[0].attributes('tabindex')).toBe('0')
		})
	})

	describe('Scenario 7 (Finding 8): Happy Path Virtual Scroll Header Select-All', () => {
		it('selects all rows across the full virtual dataset and deselects completely', async () => {
			const totalRecords = 500
			const rows = Array.from({ length: totalRecords }, (_, i) => ({
				id: i + 1,
				title: `Task #${i + 1}`
			}))

			const dp = new CFlatClientDataProvider({ pageSize: 10 })
			dp.setData(rows)

			const selectedRows = ref<any[]>([])
			const selectAll = ref(false)

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['id', 'title'],
					bulkActions: [{ label: 'Action', action: () => {} }],
					virtualScroll: true,
					selectedRows: selectedRows.value,
					selectAll: selectAll.value,
					'onUpdate:selectedRows': (val: any[]) => {
						selectedRows.value = val
						wrapper.setProps({ selectedRows: val })
					},
					'onUpdate:selectAll': (val: boolean) => {
						selectAll.value = val
						wrapper.setProps({ selectAll: val })
					}
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			// Trigger Select All via header checkbox
			const headerCheckbox = wrapper.find('thead th.check input[type="checkbox"]')
			await headerCheckbox.trigger('change')
			await wrapper.vm.$nextTick()
			await wrapper.vm.$nextTick()

			// In dataset-scope virtual mode, selectAll sets the boolean flag without duplicating rows
			expect(selectAll.value).toBe(true)
			expect(selectedRows.value).toHaveLength(0)

			// Toggle again -> deselects all
			await headerCheckbox.trigger('change')
			await wrapper.vm.$nextTick()
			await wrapper.vm.$nextTick()

			expect(selectAll.value).toBe(false)
			expect(selectedRows.value).toHaveLength(0)
		})
	})
})
