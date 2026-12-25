import { type IDataResult, type TDataRow, CServerSessionCache, useFilterLogic, type IDataFilter } from '@katlux/providers'
import { globalStorage } from '../utils/memoryStorage';
import { generateETag } from '../utils/hash'
import { createGetOnlyCacheOptions, hasBustQueryParam } from '../utils/nitroCache'

// Hierarchical file system tree data
const _generateTreeData = () => [
	// Root 1: Documents
	{ id: 1, parentId: null, name: 'Documents', size: '-', type: 'folder', modified: '2026-01-15' },
	{ id: 2, parentId: 1, name: 'Resume.pdf', size: '125 KB', type: 'file', modified: '2026-01-10' },
	{ id: 3, parentId: 1, name: 'CoverLetter.docx', size: '45 KB', type: 'file', modified: '2026-01-12' },
	{ id: 4, parentId: 1, name: 'Portfolio.pdf', size: '2.5 MB', type: 'file', modified: '2026-01-14' },

	// Root 2: Projects
	{ id: 5, parentId: null, name: 'Projects', size: '-', type: 'folder', modified: '2026-01-20' },
	{ id: 6, parentId: 5, name: 'WebApp', size: '-', type: 'folder', modified: '2026-01-18' },
	{ id: 7, parentId: 6, name: 'index.html', size: '15 KB', type: 'file', modified: '2026-01-18' },
	{ id: 8, parentId: 6, name: 'styles.css', size: '8 KB', type: 'file', modified: '2026-01-17' },
	{ id: 9, parentId: 6, name: 'app.js', size: '32 KB', type: 'file', modified: '2026-01-19' },
	{ id: 10, parentId: 5, name: 'MobileApp', size: '-', type: 'folder', modified: '2026-01-16' },
	{ id: 11, parentId: 10, name: 'MainActivity.java', size: '28 KB', type: 'file', modified: '2026-01-14' },
	{ id: 12, parentId: 10, name: 'AndroidManifest.xml', size: '5 KB', type: 'file', modified: '2026-01-13' },
	{ id: 13, parentId: 5, name: 'DesktopApp', size: '-', type: 'folder', modified: '2026-01-21' },
	{ id: 14, parentId: 13, name: 'main.py', size: '12 KB', type: 'file', modified: '2026-01-20' },
	{ id: 15, parentId: 13, name: 'config.json', size: '2 KB', type: 'file', modified: '2026-01-19' },

	// Root 3: Photos
	{ id: 16, parentId: null, name: 'Photos', size: '-', type: 'folder', modified: '2026-01-25' },
	{ id: 17, parentId: 16, name: 'Vacation', size: '-', type: 'folder', modified: '2026-01-22' },
	{ id: 18, parentId: 17, name: 'beach.jpg', size: '2.5 MB', type: 'image', modified: '2026-01-21' },
	{ id: 19, parentId: 17, name: 'sunset.jpg', size: '3.1 MB', type: 'image', modified: '2026-01-21' },
	{ id: 20, parentId: 17, name: 'mountains.jpg', size: '4.2 MB', type: 'image', modified: '2026-01-22' },
	{ id: 21, parentId: 16, name: 'Family', size: '-', type: 'folder', modified: '2026-01-24' },
	{ id: 22, parentId: 21, name: 'birthday.jpg', size: '1.8 MB', type: 'image', modified: '2026-01-23' },
	{ id: 23, parentId: 21, name: 'wedding.jpg', size: '5.2 MB', type: 'image', modified: '2026-01-24' },

	// Root 4: Music
	{ id: 24, parentId: null, name: 'Music', size: '-', type: 'folder', modified: '2026-01-26' },
	{ id: 25, parentId: 24, name: 'Rock', size: '-', type: 'folder', modified: '2026-01-25' },
	{ id: 26, parentId: 25, name: 'song1.mp3', size: '8 MB', type: 'audio', modified: '2026-01-24' },
	{ id: 27, parentId: 25, name: 'song2.mp3', size: '7.5 MB', type: 'audio', modified: '2026-01-25' },
	{ id: 28, parentId: 24, name: 'Jazz', size: '-', type: 'folder', modified: '2026-01-26' },
	{ id: 29, parentId: 28, name: 'smooth.mp3', size: '6 MB', type: 'audio', modified: '2026-01-26' },

	// Root 5: Videos
	{ id: 30, parentId: null, name: 'Videos', size: '-', type: 'folder', modified: '2026-01-27' },
	{ id: 31, parentId: 30, name: 'tutorial.mp4', size: '150 MB', type: 'video', modified: '2026-01-26' },
	{ id: 32, parentId: 30, name: 'conference.mp4', size: '500 MB', type: 'video', modified: '2026-01-27' },

	// Root 6: Downloads
	{ id: 33, parentId: null, name: 'Downloads', size: '-', type: 'folder', modified: '2026-01-28' },
	{ id: 34, parentId: 33, name: 'package.zip', size: '25 MB', type: 'archive', modified: '2026-01-27' },
	{ id: 35, parentId: 33, name: 'installer.exe', size: '45 MB', type: 'executable', modified: '2026-01-28' },
	{ id: 36, parentId: 33, name: 'readme.txt', size: '2 KB', type: 'file', modified: '2026-01-28' },

	// Root 7: Desktop
	{ id: 37, parentId: null, name: 'Desktop', size: '-', type: 'folder', modified: '2026-01-29' },
	{ id: 38, parentId: 37, name: 'notes.txt', size: '1 KB', type: 'file', modified: '2026-01-28' },
	{ id: 39, parentId: 37, name: 'shortcut.lnk', size: '1 KB', type: 'link', modified: '2026-01-29' },

	// Root 8: Backup
	{ id: 40, parentId: null, name: 'Backup', size: '-', type: 'folder', modified: '2026-01-30' },
	{ id: 41, parentId: 40, name: 'backup_2026.tar.gz', size: '2 GB', type: 'archive', modified: '2026-01-30' },
]

// Tree node structure for server-side processing
interface ITreeNodeServer {
	data: TDataRow
	id: string | number
	parentId: string | number | null
	depth: number
	hasChildren: boolean
	isExpanded: boolean
}

// Build tree structure and compute visibility server-side
function buildTreeWithVisibility(
	allData: TDataRow[],
	expandedNodes: (string | number)[],
	parentKey: string,
	idKey: string,
	expandedByDefault: boolean
): ITreeNodeServer[] {
	const nodeMap = new Map<string | number, ITreeNodeServer>()
	const childrenMap = new Map<string | number, TDataRow[]>()
	const expandedSet = new Set(expandedNodes)

	// First pass: create nodes and map children
	allData.forEach((item) => {
		const id = item[idKey] as string | number
		const rawParent = item[parentKey]
		const parentId = typeof rawParent === 'string' || typeof rawParent === 'number' ? rawParent : null

		nodeMap.set(id, {
			data: item,
			id,
			parentId,
			depth: 0,
			hasChildren: false,
			isExpanded: false
		})

		if (parentId !== null) {
			if (!childrenMap.has(parentId)) {
				childrenMap.set(parentId, [])
			}
			childrenMap.get(parentId)!.push(item)
		}
	})

	// Second pass: calculate depth and hasChildren
	const calculateDepth = (nodeId: string | number, depth: number = 0): void => {
		const node = nodeMap.get(nodeId)
		if (!node) return

		node.depth = depth
		const children = childrenMap.get(nodeId)
		if (children && children.length > 0) {
			node.hasChildren = true
			children.forEach((child) => {
				calculateDepth(child[idKey] as string | number, depth + 1)
			})
		}
	}

	nodeMap.forEach((node) => {
		if (node.parentId === null) {
			calculateDepth(node.id, 0)
		}
	})

	// Third pass: set expansion state
	nodeMap.forEach((node) => {
		const isToggled = expandedSet.has(node.id)
		node.isExpanded = expandedByDefault ? !isToggled : isToggled
	})

	// Build sorted tree order using DFS
	const sortedNodes: ITreeNodeServer[] = []
	const rootNodes = Array.from(nodeMap.values()).filter(n => n.parentId === null)

	const collectNodes = (node: ITreeNodeServer): void => {
		sortedNodes.push(node)
		const children = childrenMap.get(node.id) || []
		children.forEach(child => {
			const childNode = nodeMap.get(child[idKey] as string | number)
			if (childNode) collectNodes(childNode)
		})
	}

	rootNodes.forEach(root => collectNodes(root))
	return sortedNodes
}

// Check if node is visible (all ancestors expanded)
function isNodeVisible(
	node: ITreeNodeServer,
	nodeMap: Map<string | number, ITreeNodeServer>
): boolean {
	if (node.parentId === null) return true

	let currentId: string | number | null = node.parentId
	while (currentId !== null) {
		const parent = nodeMap.get(currentId)
		if (!parent) return false
		if (!parent.isExpanded) return false
		currentId = parent.parentId
	}
	return true
}

// Paginate tree nodes
function paginateTreeNodes(
	visibleNodes: ITreeNodeServer[],
	currentPage: number,
	pageSize: number,
	paginateBy: 'all' | 'root'
): { rows: TDataRow[], rowCount: number } {
	if (paginateBy === 'root') {
		// Paginate by root nodes
		const rootNodes = visibleNodes.filter(n => n.parentId === null)
		const startIndex = (currentPage - 1) * pageSize
		const endIndex = startIndex + pageSize
		const paginatedRoots = rootNodes.slice(startIndex, endIndex)
		const paginatedRootIds = new Set(paginatedRoots.map(n => n.id))

		// Build map for getRootId
		const nodeMap = new Map(visibleNodes.map(n => [n.id, n]))
		const getRootId = (node: ITreeNodeServer): string | number => {
			let current = node
			while (current.parentId !== null) {
				const parent = nodeMap.get(current.parentId)
				if (!parent) break
				current = parent
			}
			return current.id
		}

		const result = visibleNodes.filter(node => paginatedRootIds.has(getRootId(node)))
		return {
			rows: result.map(n => ({ ...n.data, __treeNode: n })),
			rowCount: rootNodes.length
		}
	} else {
		// Paginate all visible nodes
		const startIndex = (currentPage - 1) * pageSize
		const endIndex = startIndex + pageSize
		const result = visibleNodes.slice(startIndex, endIndex)
		return {
			rows: result.map(n => ({ ...n.data, __treeNode: n })),
			rowCount: visibleNodes.length
		}
	}
}

export default defineCachedEventHandler(async (event) => {
	const query = getQuery(event)
	const shouldBust = hasBustQueryParam(event)
	const cacheKey = '/api/treeDataList' + JSON.stringify(query)

	let resultData: IDataResult | null = null

	if (!shouldBust) {
		try {
			const cacheProvider = CServerSessionCache.getInstance()
			if (cacheProvider) {
				const cacheData = await cacheProvider.get(cacheKey, event)
				if (cacheData) {
					resultData = cacheData as IDataResult
				}
			}
		} catch (e) {
			console.warn('[API] treeDataList.get - Cache lookup skipped:', e)
		}
	}

	if (!resultData) {
		if (!globalStorage.treeData || globalStorage.treeData.length === 0) {
			globalStorage.treeData = _generateTreeData()
		}

		const allData = globalStorage.treeData

		// Check if tree parameters are provided (server-side pagination mode)
		const expandedNodes = query.expandedNodes
		const parentKey = (query.parentKey as string) || 'parentId'
		const idKey = (query.idKey as string) || 'id'
		const paginateBy = (query.paginateBy as 'all' | 'root') || 'all'
		const expandedByDefault = query.expandedByDefault === 'true' || query.expandedByDefault === true
		const pageNumber = parseInt(query.pageNumber as string) || 1
		const pageSize = parseInt(query.pageSize as string) || 10
		let filter = query.filter as unknown as IDataFilter | string | undefined
		if (typeof filter === 'string' && filter.trim() !== '') {
			try {
				filter = JSON.parse(filter) as IDataFilter
			} catch (e) {
				console.error('[API] treeDataList.get - Failed to parse filter:', e)
				filter = { active: false, field: {}, operator: 'and' } as IDataFilter
			}
		} else if (typeof filter === 'string') {
			// Handle empty string as no filter
			filter = { active: false, field: {}, operator: 'and' } as IDataFilter
		}

		const { filterData } = useFilterLogic()

		if (expandedNodes !== undefined) {
			// Server-side tree pagination mode
			// Parse expandedNodes (could be string array or comma-separated)
			let parsedExpandedNodes: (string | number)[] = []
			if (Array.isArray(expandedNodes)) {
				parsedExpandedNodes = expandedNodes.map(n => isNaN(Number(n)) ? n : Number(n))
			} else if (typeof expandedNodes === 'string' && expandedNodes) {
				try {
					const parsed = JSON.parse(expandedNodes)
					if (Array.isArray(parsed)) {
						parsedExpandedNodes = parsed.map((n: unknown) => isNaN(Number(n)) ? (n as string | number) : Number(n))
					}
				} catch {
					parsedExpandedNodes = expandedNodes.split(',').map(n => isNaN(Number(n)) ? n.trim() : Number(n))
				}
			}

			const treeNodes = buildTreeWithVisibility(
				allData,
				parsedExpandedNodes,
				parentKey,
				idKey,
				expandedByDefault
			)

			// Create node map for visibility check
			const nodeMap = new Map(treeNodes.map(n => [n.id, n]))

			// Filter Logic
			let visibleNodes: ITreeNodeServer[] = []



			if (filter && filter.active === true) {
				const { results: filteredNodes, expandedNodes: expanded } = filterData(
					treeNodes,
					filter,
					{
						treeOptions: {
							idKey,
							parentKey
						}
					}
				)

				// We need to map back to ITreeNodeServer structure and set expansion
				const expandedSet = expanded || new Set()
				visibleNodes = (filteredNodes as ITreeNodeServer[]).map(node => ({
					...node,
					isExpanded: expandedSet.has(node.id)
				}))
			} else {
				// Get visible nodes (Standard)
				visibleNodes = treeNodes.filter(node => isNodeVisible(node, nodeMap))
			}

			// Paginate
			resultData = paginateTreeNodes(visibleNodes, pageNumber, pageSize, paginateBy)

			console.log(`[API] treeDataList.get - Server-side tree pagination: page=${pageNumber}, pageSize=${pageSize}, visible=${visibleNodes.length}, total=${allData.length}`)
		} else {
			// Client-side pagination mode - return all tree data
			resultData = {
				rows: allData,
				rowCount: allData.length,
			} as IDataResult
		}

		if (!shouldBust) {
			try {
				const cacheProvider = CServerSessionCache.getInstance()
				if (cacheProvider) {
					await cacheProvider.set(cacheKey, resultData, 60 * 60 * 1000, event)
				}
			} catch (e) {
				console.warn('[API] treeDataList.get - Cache set skipped:', e)
			}
		}
	}

	// 304 Logic
	// Generate ETag by hashing the result data
	const etag = generateETag(resultData)

	setResponseHeader(event, 'ETag', etag)
	setResponseHeader(
		event,
		'Cache-Control',
		shouldBust ? 'no-store' : 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400'
	)

	const ifNoneMatch = getRequestHeader(event, 'if-none-match')
	if (ifNoneMatch === etag) {
		console.log(`[API] treeDataList.get - Returning 304 Not Modified (ETag: ${etag})`)
		setResponseStatus(event, 304)
		return ""
	}

	return resultData
}, createGetOnlyCacheOptions('treeDataList'))
