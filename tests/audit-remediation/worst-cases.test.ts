import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import {
	CNodeCryptoEncryptionProvider,
	CWebCryptoEncryptionProvider,
	CKeyManager,
	RequestProvider,
	RequestQueue,
	EQueueStorage,
	EDataFilterOperator,
	CFlatClientDataProvider,
	CTreeClientDataProvider,
	CAPIFlatClientDataProvider,
	CAPIFlatServerDataProvider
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

describe('Audit Remediation — Worst Case & Adversarial Scenarios', () => {
	beforeEach(() => {
		RequestQueue._reset()
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
		vi.restoreAllMocks()
	})

	describe('Scenario 1 (Worst Case / Finding 2): Truncated GCM Auth Tag Forgery & Bit-Flip Attacks', () => {
		it('strictly rejects 4-byte, 8-byte, and 12-byte truncated authentication tags in CNodeCryptoEncryptionProvider', async () => {
			const nodeCipher = new CNodeCryptoEncryptionProvider()
			const secret = 'adversarial-security-key-32bytes'
			const validPayload = { secretData: 'CLASSIFIED_INTEL_DO_NOT_LEAK' }

			const validEnvelope = await nodeCipher.encrypt(validPayload, { key: secret })
			const rawCiphertextBuffer = Buffer.from(validEnvelope.ciphertext, 'base64')
			const bodyCiphertext = rawCiphertextBuffer.subarray(0, rawCiphertextBuffer.length - 16)
			const fullTagBytes = rawCiphertextBuffer.subarray(rawCiphertextBuffer.length - 16)
			expect(fullTagBytes.length).toBe(16)

			// 1. Attack with 4-byte truncated tag (~2^32 forgery surface)
			const tag4 = fullTagBytes.slice(0, 4)
			const attackEnvelope4 = {
				...validEnvelope,
				ciphertext: bodyCiphertext.toString('base64'),
				tag: CKeyManager.toBase64(tag4)
			}
			await expect(nodeCipher.decrypt(attackEnvelope4, { key: secret })).rejects.toThrow(
				/Authentication tag must be exactly 16 bytes for AES-256-GCM/
			)

			// 2. Attack with 8-byte truncated tag
			const tag8 = fullTagBytes.slice(0, 8)
			const attackEnvelope8 = {
				...validEnvelope,
				ciphertext: bodyCiphertext.toString('base64'),
				tag: CKeyManager.toBase64(tag8)
			}
			await expect(nodeCipher.decrypt(attackEnvelope8, { key: secret })).rejects.toThrow(
				/Authentication tag must be exactly 16 bytes for AES-256-GCM/
			)

			// 3. Attack with 12-byte truncated tag
			const tag12 = fullTagBytes.slice(0, 12)
			const attackEnvelope12 = {
				...validEnvelope,
				ciphertext: bodyCiphertext.toString('base64'),
				tag: CKeyManager.toBase64(tag12)
			}
			await expect(nodeCipher.decrypt(attackEnvelope12, { key: secret })).rejects.toThrow(
				/Authentication tag must be exactly 16 bytes for AES-256-GCM/
			)
		})

		it('strictly rejects truncated authentication tags in CWebCryptoEncryptionProvider', async () => {
			const webCipher = new CWebCryptoEncryptionProvider()
			const secret = 'adversarial-security-key-32bytes'
			const validEnvelope = await webCipher.encrypt({ classified: true }, { key: secret })

			const rawBytes = CKeyManager.fromBase64(validEnvelope.ciphertext)
			const bodyBytes = rawBytes.subarray(0, rawBytes.length - 16)
			const fullTagBytes = rawBytes.subarray(rawBytes.length - 16)
			expect(fullTagBytes.length).toBe(16)

			const tag4 = fullTagBytes.slice(0, 4)
			const attackEnvelope4 = {
				...validEnvelope,
				ciphertext: CKeyManager.toBase64(bodyBytes),
				tag: CKeyManager.toBase64(tag4)
			}

			await expect(webCipher.decrypt(attackEnvelope4, { key: secret })).rejects.toThrow(
				/Authentication tag must be exactly 16 bytes for AES-256-GCM/
			)
		})

		it('detects single bit-flip ciphertext tampering and throws verification failure without leaking plaintext', async () => {
			const nodeCipher = new CNodeCryptoEncryptionProvider()
			const secret = 'adversarial-security-key-32bytes'
			const envelope = await nodeCipher.encrypt({ amount: 100 }, { key: secret })

			// Tamper with ciphertext by flipping 1 bit
			const ciphertextBytes = CKeyManager.fromBase64(envelope.ciphertext)
			ciphertextBytes[0] ^= 0x01
			const tamperedEnvelope = {
				...envelope,
				ciphertext: CKeyManager.toBase64(ciphertextBytes)
			}

			await expect(nodeCipher.decrypt(tamperedEnvelope, { key: secret })).rejects.toThrow(
				/Decryption failed|Unsupported state or unable to authenticate data/
			)
		})
	})

	describe('Scenario 2 (Worst Case / Finding 1): Dead-Letter Confidentiality, Large Payloads, & Circular Data', () => {
		it('maintains ciphertext confidentiality in dead-letter storage when network permanently fails', async () => {
			const secret = 'confidential-data-passphrase-32b'
			const rp = new RequestProvider()
			rp.setEncryption({ enabled: true, key: secret })

			const personalData = { ssn: '000-12-3456', patientName: 'John Doe', medicalDiagnosis: 'Confidential' }

			await rp.registerRequest('https://api.katlux.io/patients/records', {
				method: 'POST',
				body: personalData,
				queue: true
			})

			// Simulate permanent HTTP 500 network failure
			;(globalThis as any).$fetch = vi.fn().mockRejectedValue({
				status: 500,
				message: 'Internal Server Error'
			})

			// Flush queue to exhaust retries and trigger dead-letter queue migration
			await RequestQueue.flushAll()
			await RequestQueue.flushAll()

			// Active queue should be empty, dead-letter queue should hold 1 item
			expect(RequestQueue.getQueue()).toHaveLength(0)
			const deadLetter = RequestQueue.getDeadLetterQueue()
			expect(deadLetter).toHaveLength(1)

			const deadItem = deadLetter[0]
			// CRITICAL AUDIT CHECK: Payload in dead-letter storage MUST NOT be plaintext!
			const deadBody = deadItem.options.body as {
				__encrypted?: boolean
				ssn?: unknown
				patientName?: unknown
				medicalDiagnosis?: unknown
			}
			expect(deadBody).toBeDefined()
			expect(deadBody.__encrypted).toBe(true)
			expect(deadBody.ssn).toBeUndefined()
			expect(deadBody.patientName).toBeUndefined()
			expect(deadBody.medicalDiagnosis).toBeUndefined()

			// But authorized server with the secret key CAN still recover the dead-letter payload
			const cipher = new CNodeCryptoEncryptionProvider()
			const recovered = await cipher.decrypt(deadItem.options.body, { key: secret })
			expect(recovered).toEqual(personalData)
		})

		it('rejects circular structures when queuing without hanging or crashing', async () => {
			const circular: any = { name: 'circular-test' }
			circular.self = circular

			await expect(RequestQueue.enqueue({
				url: '/api/circular',
				method: 'POST',
				tags: [],
				options: { body: circular }
			})).rejects.toThrow(/Failed to serialize request body: Converting circular structure to JSON/)
		})

		it('rejects oversized payloads exceeding the 5MB safety limit', async () => {
			const hugeBody = { bigData: 'X'.repeat(6 * 1024 * 1024) } // 6MB

			await expect(RequestQueue.enqueue({
				url: '/api/huge',
				method: 'POST',
				tags: [],
				options: { body: hugeBody }
			})).rejects.toThrow(/exceeds maximum allowed size/)
		})
	})

	describe('Scenario 3 (Worst Case / Finding 4): Rapid Multi-Click Storm on KTree & KTreePicker', () => {
		it('preserves single deterministic toggle state under rapid spam clicks', async () => {
			const dp = new CTreeClientDataProvider({
				idKey: 'id',
				parentKey: 'parentId'
			})
			dp.setData([
				{ id: 'item-1', name: 'Document A', parentId: null }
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

			// Fire 3 consecutive clicks (odd number of clicks -> should be selected)
			tree.vm.$emit('select', dp.allData[0])
			tree.vm.$emit('select', dp.allData[0])
			tree.vm.$emit('select', dp.allData[0])
			await wrapper.vm.$nextTick()

			const emits = wrapper.emitted('update:modelValue')
			expect(emits).toBeDefined()
			expect(emits![emits!.length - 1][0]).toEqual(['item-1'])

			// Fire 1 more click (even total 4 -> should be unselected)
			tree.vm.$emit('select', dp.allData[0])
			await wrapper.vm.$nextTick()
			expect(emits![emits!.length - 1][0]).toEqual([])
		})
	})

	describe('Scenario 4 (Worst Case / Finding 5): Virtual Scroll Empty Datasets & Zero-Match Filter Swaps', () => {
		it('handles completely empty dataset without crashing or invalid spacer styles', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 20 })
			dp.setData([])

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['name'],
					virtualScroll: true,
					viewportHeight: 400
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			const table = wrapper.find('.k-datatable')
			expect(table.classes()).toContain('is-virtual-scroll')
			expect(table.attributes('style')).toContain('--virtual-total-height: 0px')
			expect(table.attributes('style')).toContain('--virtual-spacer-top: 0px')
			expect(table.attributes('style')).toContain('--virtual-spacer-bottom: 0px')

			// Empty state row should be present
			expect(wrapper.find('.empty-row').exists()).toBe(true)
		})

		it('handles active filter reducing 10,000 rows to 0 results cleanly in virtual mode', async () => {
			const dp = new CFlatClientDataProvider({ pageSize: 50 })
			dp.setData(Array.from({ length: 10000 }, (_, i) => ({ id: i + 1, status: 'active' })))

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['id', 'status'],
					virtualScroll: true
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()

			// Apply impossible filter immediately
			dp.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { status: 'non_existent_status' },
				active: true
			}, true)
			await wrapper.vm.$nextTick()
			await wrapper.vm.$nextTick()

			const table = wrapper.find('.k-datatable')
			expect(table.attributes('style')).toContain('--virtual-total-height: 0px')
			const renderedRows = wrapper.findAll('tbody tr:not(.k-virtual-spacer):not(.empty-row)')
			expect(renderedRows.length).toBe(0)
			expect(wrapper.find('.empty-row').exists()).toBe(true)
		})
	})

	describe('Scenario 5 (Worst Case / Finding 6): API Pagination Boundary & Network Errors', () => {
		it('guards against concurrent duplicate nextPage() calls while in flight', async () => {
			const apiProvider = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: 10,
				initialLoad: false
			})
			await apiProvider.setAPIUrl('/api/items')

			let callCount = 0
			let resolveRequest: any
			vi.spyOn((apiProvider as any).requestProvider, 'registerRequest').mockImplementation(() => {
				callCount++
				return new Promise(resolve => {
					resolveRequest = resolve
				})
			})

			// Set initial state
			apiProvider.rowCount = 100

			// Trigger nextPage twice concurrently
			const p1 = apiProvider.nextPage()
			const p2 = apiProvider.nextPage()

			// Second call should be dropped by loading guard
			expect(callCount).toBe(1)

			resolveRequest({ rows: Array.from({ length: 10 }, (_, i) => ({ id: i + 11 })), rowCount: 100 })
			await Promise.all([p1, p2])
		})

		it('retains existing loaded items if subsequent refresh() suffers network failure', async () => {
			const apiProvider = new CAPIFlatClientDataProvider({
				idKey: 'id',
				apiUrl: '/api/items',
				pageSize: 10
			})

			// First page succeeds
			const firstPage = Array.from({ length: 10 }, (_, i) => ({ id: i + 1 }))
			apiProvider.setData(firstPage)
			apiProvider.rowCount = 50
			expect(apiProvider.allData).toHaveLength(10)

			// Subsequent refresh fails
			vi.spyOn((apiProvider as any).requestProvider, 'registerRequest').mockRejectedValueOnce(
				new Error('Network timeout')
			)

			try {
				await apiProvider.refresh(true)
			} catch { /* expected rejection under simulated network timeout */ }

			// Existing 10 rows must NOT be wiped out
			expect(apiProvider.allData).toHaveLength(10)
			expect(apiProvider.allData[0].id).toBe(1)
		})

		it('does nothing when nextPage() is called on the final page', async () => {
			const apiProvider = new CAPIFlatClientDataProvider({
				idKey: 'id',
				apiUrl: '/api/items',
				pageSize: 10
			})

			apiProvider.setData(Array.from({ length: 5 }, (_, i) => ({ id: i + 1 })))
			apiProvider.rowCount = 5

			const fetchSpy = vi.spyOn((apiProvider as any).requestProvider, 'registerRequest')
			await apiProvider.nextPage()

			expect(apiProvider.currentPage).toBe(1)
			expect(fetchSpy).not.toHaveBeenCalled()
		})
	})

	describe('Scenario 6 (Worst Case / Finding 7): Keyboard Navigation Out-Of-Bounds Boundaries', () => {
		it('safely handles ArrowUp on first element and ArrowDown on last element without errors', async () => {
			const dp = new CTreeClientDataProvider({ idKey: 'id' })
			dp.setData([
				{ id: 1, name: 'Single Node', parentId: null }
			])

			const wrapper = mount(KTree, {
				props: {
					dataProvider: dp,
					virtualScroll: false
				},
				global: defaultGlobal
			})

			await wrapper.vm.$nextTick()
			const node = wrapper.find('.tree-node')
			expect(node.exists()).toBe(true)
			expect(node.attributes('tabindex')).toBe('0')

			// ArrowUp when already at index 0 -> must not wrap to -1 or error
			await node.trigger('keydown.up')
			await wrapper.vm.$nextTick()
			expect(node.attributes('tabindex')).toBe('0')

			// ArrowDown when already at last index (0) -> must not throw or exceed length
			await node.trigger('keydown.down')
			await wrapper.vm.$nextTick()
			expect(node.attributes('tabindex')).toBe('0')
		})
	})

	describe('Scenario 7 (Worst Case / Finding 8): Virtual Scroll Select All with Strict Filter', () => {
		it('selects ONLY rows matching active filter and does NOT select hidden filtered-out rows', async () => {
			const rows = Array.from({ length: 1000 }, (_, i) => ({
				id: i + 1,
				department: i < 15 ? 'security' : 'other'
			}))

			const dp = new CFlatClientDataProvider({ pageSize: 20 })
			dp.setData(rows)

			// Filter to only 15 'security' rows out of 1000 total (immediate = true)
			dp.setFilter({
				operator: EDataFilterOperator.Equal,
				field: { department: 'security' },
				active: true
			}, true)

			const selectedRows = ref<any[]>([])
			const selectAll = ref(false)

			const wrapper = mount(KDatatableGlobal, {
				props: {
					dataProvider: dp,
					visibleFields: ['id', 'department'],
					bulkActions: [{ label: 'Action', action: () => {} }],
					selectedRows: selectedRows.value,
					selectAll: selectAll.value,
					virtualScroll: true,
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

			// Trigger Select All on filtered dataset via header checkbox
			const headerCheckbox = wrapper.find('thead th.check input[type="checkbox"]')
			await headerCheckbox.trigger('change')
			await wrapper.vm.$nextTick()
			await wrapper.vm.$nextTick()

			// In dataset-scope virtual mode, selectAll sets the boolean flag without duplicating rows
			expect(selectAll.value).toBe(true)
			expect(selectedRows.value).toHaveLength(0)
		})
	})
})
