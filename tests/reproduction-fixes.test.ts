import { describe, it, expect } from 'vitest'
import { ref } from 'vue'
import { CFlatClientDataProvider } from '../packages/katlux-providers/services/DataProvider/CFlatClientDataProvider'
import { CTreeClientDataProvider } from '../packages/katlux-providers/services/DataProvider/CTreeClientDataProvider'
import { useKComboboxLogic } from '../packages/katlux-toolkit/src/runtime/components/KCombobox/KCombobox.logic'
import { useKCompositeInputLogic } from '../packages/katlux-toolkit/src/runtime/components/KCompositeInput/KCompositeInput.logic'
import { useKTreeLogic } from '../packages/katlux-toolkit/src/runtime/components/KTree/KTree.logic'

describe('User Reported Bug Fixes Verification', () => {
	it('Issue 1: Combobox selected item is decrypted and selecting item preserves plaintext label', async () => {
		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: 'katlux-client-secret-passphrase-32ch',
				fields: ['label', 'secretToken']
			}
		})

		const items = [
			{ id: 1, label: 'Stripe Secret', secretToken: 'sk_live_123' },
			{ id: 2, label: 'AWS Key', secretToken: 'arn:aws:456' },
			{ id: 3, label: 'Database Replication Passphrase', secretToken: 'pg_sec_789' }
		]
		await provider.setData(items)

		// Ensure allData is encrypted
		expect((provider.allData[0] as any).label).toHaveProperty('__encrypted', true)
		// Ensure pageData is decrypted
		expect((provider.pageData[0] as any).label).toBe('Stripe Secret')

		const modelValue = ref(1)
		const emit = (event: string, val: any) => {
			if (event === 'update:modelValue') {
				modelValue.value = val
			}
		}

		const logic = useKComboboxLogic({
			dataProvider: provider,
			modelValue: modelValue.value,
			labelField: 'label',
			valueField: 'id',
			multiSelect: false
		} as any, emit)

		// Initial selection should be decrypted
		const initialContent = logic.getSelectedContent()
		expect(initialContent).toHaveLength(1)
		expect(initialContent[0].label).toBe('Stripe Secret')
		expect(initialContent[0].label.__encrypted).toBeUndefined()

		// Select another item (id: 3)
		const option3 = (provider.pageData as any[]).find(opt => opt.id === 3)
		logic.selectItem(option3)

		// Model value updated to 3
		expect(modelValue.value).toBe(3)

		// getSelectedContent must return decrypted plaintext
		const updatedContent = logic.getSelectedContent()
		expect(updatedContent).toHaveLength(1)
		expect(updatedContent[0].label).toBe('Database Replication Passphrase')
		expect(updatedContent[0].label.__encrypted).toBeUndefined()
	})

	it('Issue 3: Composite input selected value is decrypted', async () => {
		const provider = new CFlatClientDataProvider({
			idKey: 'code',
			encryption: {
				enabled: true,
				key: 'katlux-client-secret-passphrase-32ch',
				fields: ['label', 'secretIdentifier']
			}
		})

		const items = [
			{ code: 'vault', label: 'Corporate Vault (CH-8921)', secretIdentifier: 'VAULT-001' },
			{ code: 'swift', label: 'SWIFT Transfer Channel (DE-4410)', secretIdentifier: 'SWIFT-002' }
		]
		await provider.setData(items)

		const emit = () => {}
		const logic = useKCompositeInputLogic({
			dataProvider: provider,
			selectionValue: 'vault',
			selectionKeyField: 'code',
			labelField: 'label',
			valueField: 'code',
			type: 'textbox'
		} as any, emit)

		const resolved = logic.resolvedSelectionItem.value
		expect(resolved).toBeDefined()
		expect(resolved.code).toBe('vault')
		expect(resolved.label).toBe('Corporate Vault (CH-8921)')
		expect(resolved.label.__encrypted).toBeUndefined()
	})

	it('Issue 4: Decrypted data remains decrypted on Collapse/Expand in CTreeClientDataProvider', async () => {
		const treeProvider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			expandedByDefault: true,
			encryption: {
				enabled: true,
				key: 'katlux-client-secret-passphrase-32ch',
				fields: ['name', 'vaultCode']
			}
		})

		const treeNodes = [
			{ id: 1, parentId: null, name: 'Project Vault [Top Secret]', vaultCode: 'SEC-001' },
			{ id: 2, parentId: 1, name: 'Cryptographic Modules', vaultCode: 'SEC-002' },
			{ id: 3, parentId: 2, name: 'quantum-mesh-cipher.key', vaultCode: 'SEC-003' }
		]

		await treeProvider.setData(treeNodes)

		// Check initial decrypted pageData & allVisibleRows
		expect((treeProvider.allData[0] as any).name).toHaveProperty('__encrypted', true)
		expect((treeProvider.pageData[0] as any).name).toBe('Project Vault [Top Secret]')
		expect((treeProvider.allVisibleRows[0] as any).name).toBe('Project Vault [Top Secret]')

		// Collapse node 1
		treeProvider.collapse(1)
		expect(treeProvider.pageData[0].name).toBe('Project Vault [Top Secret]')
		expect(treeProvider.allVisibleRows[0].name).toBe('Project Vault [Top Secret]')
		expect((treeProvider.pageData[0] as any).name.__encrypted).toBeUndefined()

		// Re-expand node 1
		treeProvider.expand(1)
		expect(treeProvider.pageData[0].name).toBe('Project Vault [Top Secret]')
		expect(treeProvider.allVisibleRows[0].name).toBe('Project Vault [Top Secret]')
		expect(treeProvider.pageData[1].name).toBe('Cryptographic Modules')
		expect(treeProvider.allVisibleRows[1].name).toBe('Cryptographic Modules')
		expect((treeProvider.pageData[0] as any).name.__encrypted).toBeUndefined()
		expect((treeProvider.pageData[1] as any).name.__encrypted).toBeUndefined()

		// Toggle node 1
		treeProvider.toggleNode(1) // collapse
		expect(treeProvider.pageData[0].name).toBe('Project Vault [Top Secret]')
		treeProvider.toggleNode(1) // expand
		expect(treeProvider.pageData[0].name).toBe('Project Vault [Top Secret]')
		expect(treeProvider.pageData[1].name).toBe('Cryptographic Modules')
		expect((treeProvider.pageData[0] as any).name.__encrypted).toBeUndefined()
		expect((treeProvider.pageData[1] as any).name.__encrypted).toBeUndefined()
	})

	it('Issue 5: Tree / TreePicker loading reactively turns false after data finishes loading', async () => {
		const treeProvider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId'
		})

		const logic = useKTreeLogic({
			dataProvider: treeProvider
		} as any)

		// Set data
		await treeProvider.setData([
			{ id: 1, parentId: null, name: 'Root 1' },
			{ id: 2, parentId: 1, name: 'Child 1' }
		])

		// After setData: loading MUST reactively turn false!
		expect(treeProvider.loading).toBe(false)
		expect(treeProvider.initialLoad).toBe(false)
		expect(logic.loading.value).toBe(false)
	})

	it('Issue 6: CFlatClientDataProvider only decrypts active page slice when pageSize > 0, and decrypts _rowMap when pageSize <= 0', async () => {
		const items = Array.from({ length: 50 }, (_, i) => ({
			id: i + 1,
			name: `Task Item ${i + 1}`,
			secretData: `Sensitive payload ${i + 1}`
		}))

		const provider = new CFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: 'katlux-client-secret-passphrase-32ch',
				fields: ['name', 'secretData']
			}
		})

		await provider.setData(items)

		// 1. In paged mode (pageSize = 10):
		// Active pageData (10 items) MUST be decrypted
		expect(provider.pageData.length).toBe(10)
		expect(provider.pageData[0].name).toBe('Task Item 1')
		expect(provider.pageData[0].secretData).toBe('Sensitive payload 1')
		expect((provider.pageData[0] as any).name.__encrypted).toBeUndefined()

		// _rowMap MUST NOT be decrypted (retains encrypted ciphertext for zero-trust at rest)
		expect(provider.rowMap.length).toBe(50)
		expect((provider.rowMap[0] as any).name).toHaveProperty('__encrypted', true)
		expect((provider.rowMap[15] as any).name).toHaveProperty('__encrypted', true)
		expect((provider.rowMap[49] as any).name).toHaveProperty('__encrypted', true)

		// Navigate to Page 2
		provider.setCurrentPage(2)
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(10)
		expect(provider.pageData[0].name).toBe('Task Item 11')
		expect(provider.pageData[0].secretData).toBe('Sensitive payload 11')
		expect((provider.pageData[0] as any).name.__encrypted).toBeUndefined()

		// _rowMap still remains encrypted
		expect((provider.rowMap[15] as any).name).toHaveProperty('__encrypted', true)

		// 2. In unpaged mode (pageSize <= 0):
		// Switch to unpaged mode
		provider.setPageSize(0)
		await provider.loadPageData()

		// Both pageData is fully decrypted, while _rowMap retains ciphertext invariant
		expect(provider.pageData.length).toBe(50)
		expect(provider.rowMap.length).toBe(50)
		expect(provider.pageData[0].name).toBe('Task Item 1')
		expect((provider.pageData[0] as any).name.__encrypted).toBeUndefined()
		expect(provider.pageData[15].name).toBe('Task Item 16')
		expect((provider.pageData[15] as any).name.__encrypted).toBeUndefined()
		expect(provider.pageData[49].name).toBe('Task Item 50')
		expect((provider.pageData[49] as any).name.__encrypted).toBeUndefined()
		expect((provider.rowMap[0] as any).name.__encrypted).toBe(true)
	})

	it('Issue 7: CTreeClientDataProvider only decrypts active page slice when pageSize > 0, and decrypts all visible nodes when pageSize <= 0', async () => {
		const treeItems = Array.from({ length: 30 }, (_, i) => ({
			id: i + 1,
			parentId: null,
			name: `Tree Node ${i + 1}`,
			secretData: `Secret Payload ${i + 1}`
		}))

		const provider = new CTreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10,
			expandedByDefault: true,
			encryption: {
				enabled: true,
				key: 'katlux-client-secret-passphrase-32ch',
				fields: ['name', 'secretData']
			}
		})

		await provider.setData(treeItems)

		// 1. In paged mode (pageSize = 10):
		// Active pageData (10 items) MUST be decrypted
		expect(provider.pageData.length).toBe(10)
		expect(provider.pageData[0].name).toBe('Tree Node 1')
		expect(provider.pageData[0].secretData).toBe('Secret Payload 1')
		expect((provider.pageData[0] as any).name.__encrypted).toBeUndefined()

		// Nodes outside active page slice (e.g. index 15) MUST NOT be decrypted in allData or allVisibleNodes
		expect((provider.allData[15] as any).name).toHaveProperty('__encrypted', true)
		expect((provider.allVisibleRows[15] as any).name).toHaveProperty('__encrypted', true)

		// 2. In unpaged mode (pageSize <= 0):
		provider.setPageSize(0)
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(30)
		expect(provider.allVisibleRows.length).toBe(30)
		expect(provider.pageData[0].name).toBe('Tree Node 1')
		expect(provider.allVisibleRows[0].name).toBe('Tree Node 1')
		expect((provider.allVisibleRows[0] as any).name.__encrypted).toBeUndefined()
		expect(provider.allVisibleRows[15].name).toBe('Tree Node 16')
		expect((provider.allVisibleRows[15] as any).name.__encrypted).toBeUndefined()
		expect(provider.allVisibleRows[29].name).toBe('Tree Node 30')
		expect((provider.allVisibleRows[29] as any).name.__encrypted).toBeUndefined()
	})

	it('Issue 8: CAPIFlatClientDataProvider only decrypts active page slice when pageSize > 0, and decrypts _rowMap when pageSize <= 0', async () => {
		const items = Array.from({ length: 30 }, (_, i) => ({
			id: i + 1,
			name: `API Customer ${i + 1}`,
			secretData: `API Secret ${i + 1}`
		}))

		const key = 'katlux-client-secret-passphrase-32ch'
		const { encryptRows } = await import('../packages/katlux-providers/services/DataProvider/encryptionHelpers')
		const encryptedItems = await encryptRows(items, { enabled: true, key, fields: ['name', 'secretData'] })

		const mockFetch = vi.fn().mockResolvedValue(encryptedItems)
		;(globalThis as any).$fetch = mockFetch

		const { CAPIFlatClientDataProvider } = await import('../packages/katlux-providers')
		const provider = new CAPIFlatClientDataProvider({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key,
				fields: ['name', 'secretData']
			}
		})

		await provider.setAPIUrl('/api/test-clientside-flat')

		// 1. In paged mode (pageSize = 10):
		expect(provider.pageData.length).toBe(10)
		expect(provider.pageData[0].name).toBe('API Customer 1')
		expect(provider.pageData[0].secretData).toBe('API Secret 1')
		expect((provider.pageData[0] as any).name.__encrypted).toBeUndefined()

		// allData and _rowMap MUST retain ciphertext in memory
		expect(provider.allData.length).toBe(30)
		expect(provider.rowMap.length).toBe(30)
		expect((provider.allData[0] as any).name).toHaveProperty('__encrypted', true)
		expect((provider.allData[15] as any).name).toHaveProperty('__encrypted', true)
		expect((provider.rowMap[15] as any).name).toHaveProperty('__encrypted', true)

		// Navigate to Page 2
		provider.setCurrentPage(2)
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(10)
		expect(provider.pageData[0].name).toBe('API Customer 11')
		expect(provider.pageData[0].secretData).toBe('API Secret 11')
		expect((provider.allData[15] as any).name).toHaveProperty('__encrypted', true)

		// 2. In unpaged mode (pageSize <= 0):
		provider.setPageSize(0)
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(30)
		expect(provider.rowMap.length).toBe(30)
		expect(provider.pageData[0].name).toBe('API Customer 1')
		expect((provider.pageData[0] as any).name.__encrypted).toBeUndefined()
		expect(provider.pageData[15].name).toBe('API Customer 16')
		expect((provider.pageData[15] as any).name.__encrypted).toBeUndefined()
		expect((provider.rowMap[0] as any).name.__encrypted).toBe(true)
	}, 15000)

	it('Issue 9: CAPITreeClientDataProvider only decrypts active page slice when pageSize > 0, and decrypts all visible nodes when pageSize <= 0', async () => {
		const treeItems = Array.from({ length: 30 }, (_, i) => ({
			id: i + 1,
			parentId: null,
			name: `API Tree ${i + 1}`,
			secretData: `API Secret ${i + 1}`
		}))

		const key = 'katlux-client-secret-passphrase-32ch'
		const { encryptRows } = await import('../packages/katlux-providers/services/DataProvider/encryptionHelpers')
		const encryptedItems = await encryptRows(treeItems, { enabled: true, key, fields: ['name', 'secretData'] })

		const mockFetch = vi.fn().mockResolvedValue(encryptedItems)
		;(globalThis as any).$fetch = mockFetch

		const { CAPITreeClientDataProvider } = await import('../packages/katlux-providers')
		const provider = new CAPITreeClientDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 10,
			expandedByDefault: true,
			encryption: {
				enabled: true,
				key,
				fields: ['name', 'secretData']
			}
		})

		await provider.setAPIUrl('/api/test-clientside-tree')

		// 1. In paged mode (pageSize = 10):
		expect(provider.pageData.length).toBe(10)
		expect(provider.pageData[0].name).toBe('API Tree 1')
		expect(provider.pageData[0].secretData).toBe('API Secret 1')
		expect((provider.pageData[0] as any).name.__encrypted).toBeUndefined()

		// Nodes outside active page slice (e.g. index 15) MUST retain ciphertext in memory
		expect((provider.allData[15] as any).name).toHaveProperty('__encrypted', true)
		expect((provider.allVisibleRows[15] as any).name).toHaveProperty('__encrypted', true)

		// Navigate to Page 2
		provider.setCurrentPage(2)
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(10)
		expect(provider.pageData[0].name).toBe('API Tree 11')
		expect(provider.pageData[0].secretData).toBe('API Secret 11')
		expect((provider.allData[15] as any).name).toHaveProperty('__encrypted', true)

		// 2. In unpaged mode (pageSize <= 0):
		provider.setPageSize(0)
		await provider.loadPageData()

		expect(provider.pageData.length).toBe(30)
		expect(provider.allVisibleRows.length).toBe(30)
		expect(provider.pageData[0].name).toBe('API Tree 1')
		expect(provider.allVisibleRows[0].name).toBe('API Tree 1')
		expect((provider.allVisibleRows[0] as any).name.__encrypted).toBeUndefined()
		expect(provider.allVisibleRows[15].name).toBe('API Tree 16')
		expect((provider.allVisibleRows[15] as any).name.__encrypted).toBeUndefined()
	}, 15000)
})


