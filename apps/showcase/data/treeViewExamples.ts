import { EDataFilterOperator, type IDataFilter } from '@katlux/providers'

export const STATIC_TREE_DATA = [
	{ id: 1, parentId: null, name: 'Root Folder', size: '-', type: 'folder', modified: '2026-01-15' },
	{ id: 2, parentId: 1, name: 'Document.pdf', size: '125 KB', type: 'file', modified: '2026-01-10' },
	{ id: 3, parentId: 1, name: 'Subfolder', size: '-', type: 'folder', modified: '2026-01-12' },
	{ id: 4, parentId: 3, name: 'Nested.txt', size: '5 KB', type: 'file', modified: '2026-01-11' },
	{ id: 5, parentId: null, name: 'Another Root', size: '-', type: 'folder', modified: '2026-01-20' },
	{ id: 6, parentId: 5, name: 'Image.jpg', size: '2 MB', type: 'image', modified: '2026-01-19' }
]

export const TREE_VIEW_COLUMNS = [
	{ field: 'type', header: 'Type', width: '80px' },
	{ field: 'name', header: 'Name', width: '300px' },
	{ field: 'size', header: 'Size', width: '100px' },
	{ field: 'modified', header: 'Modified', width: '120px' }
]

export const VIRTUAL_TREE_COLUMNS = [
	{ field: 'name', header: 'Hierarchy Item', width: '60%' },
	{ field: 'type', header: 'Type', width: '20%' },
	{ field: 'size', header: 'Size', width: '20%' }
]

export const ENCRYPTED_TREEVIEW_COLUMNS = [
	{ field: 'entity', header: 'Division / Unit' },
	{ field: 'securityLead', header: 'Security Officer' },
	{ field: 'clearanceCode', header: 'Clearance Code' },
	{ field: 'budget', header: 'Operating Budget' }
]

export const ENCRYPTED_TREEVIEW_NODES = [
	{ id: 1, parentId: null, entity: 'Defense Systems Group', securityLead: 'Gen. Samantha Cross', clearanceCode: 'LVL-5-COSMIC', budget: '$42,500,000' },
	{ id: 2, parentId: 1, entity: 'Quantum Cryptography Lab', securityLead: 'Dr. Aris Thorne', clearanceCode: 'LVL-5-QUANTUM', budget: '$18,200,000' },
	{ id: 3, parentId: 2, entity: 'Key Distribution Mesh', securityLead: 'Ingrid Lindholm', clearanceCode: 'LVL-4-RESTRICTED', budget: '$6,400,000' },
	{ id: 4, parentId: 1, entity: 'Autonomous Fleet Ops', securityLead: 'Cmdr. Vance Miller', clearanceCode: 'LVL-4-RESTRICTED', budget: '$12,800,000' },
	{ id: 5, parentId: null, entity: 'Corporate Identity Tier', securityLead: 'Elena Rostova', clearanceCode: 'LVL-3-CONFIDENTIAL', budget: '$8,100,000' },
	{ id: 6, parentId: 5, entity: 'Zero-Trust Gateways', securityLead: 'Marcus Vance', clearanceCode: 'LVL-3-CONFIDENTIAL', budget: '$3,900,000' }
]

export function generate5kHierarchy() {
	const nodes: Array<{ id: number; parentId: number | null; name: string; type: string; size: string }> = []
	let id = 1
	for (let r = 1; r <= 20; r++) {
		const rootId = id++
		nodes.push({ id: rootId, parentId: null, name: `Department ${r}`, type: 'folder', size: '-' })
		for (let c = 1; c <= 10; c++) {
			const catId = id++
			nodes.push({ id: catId, parentId: rootId, name: `Team ${r}.${c}`, type: 'folder', size: '-' })
			for (let item = 1; item <= 24; item++) {
				const itemId = id++
				nodes.push({
					id: itemId,
					parentId: catId,
					name: `Resource ${r}.${c}.${item}`,
					type: 'file',
					size: `${(item * 12) % 500 + 10} KB`
				})
			}
		}
	}
	return nodes
}

interface ITreeSelectionNode {
	id?: string | number
}

const isTreeSelectionNode = (item: unknown): item is { id: string | number } =>
	typeof item === 'object' &&
	item !== null &&
	'id' in item &&
	(item as ITreeSelectionNode).id !== undefined &&
	(item as ITreeSelectionNode).id !== null

export function buildTreeFilter(selected: unknown, name: string, type: string): IDataFilter {
	const filters: IDataFilter[] = []
	if (name) {
		filters.push({ operator: EDataFilterOperator.In, field: { name }, active: true })
	}
	if (type) {
		filters.push({ operator: EDataFilterOperator.In, field: { type }, active: true })
	}
	if (selected) {
		if (Array.isArray(selected) && selected.length > 0) {
			const orFilters = selected.filter(isTreeSelectionNode).map(item => ({
				operator: EDataFilterOperator.Equal,
				field: { id: item.id },
				active: true
			}))
			if (orFilters.length > 0) {
				filters.push({ operator: EDataFilterOperator.Or, field: orFilters, active: true })
			}
		} else if (!Array.isArray(selected) && isTreeSelectionNode(selected)) {
			filters.push({ operator: EDataFilterOperator.Equal, field: { id: selected.id }, active: true })
		}
	}
	return { operator: EDataFilterOperator.And, field: filters, active: filters.length > 0 }
}

