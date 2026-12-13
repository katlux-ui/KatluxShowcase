export const generateDateData = () => {
	return [
		{ id: 1, resource: 'Engineering Department', parentId: null, tasks: [] },
		{
			id: 100,
			resource: 'Project Alpha',
			parentId: 1,
			type: 'project',
			tasks: [
				{ id: 'p1', title: 'Phase 1: Research', startDate: '2026-03-01', endDate: '2026-03-03', color: '#475569', type: 'project', appearance: 'filled' },
				{ id: 'p2', title: 'Phase 2: Planning', startDate: '2026-03-04', endDate: '2026-03-06', color: '#94a3b8', type: 'project', appearance: 'bordered' },
				{ id: 'p3', title: 'Phase 3: Execution', startDate: '2026-03-07', endDate: '2026-03-10', color: '#cbd5e1', type: 'project', appearance: 'dashed' }
			]
		},
		{
			id: 11,
			resource: 'Alice (Frontend)',
			parentId: 100,
			type: 'frontend',
			tasks: [
				{ id: 't3', title: 'Initial Design', startDate: '2026-02-20', endDate: '2026-02-28', color: '#1d4ed8', appearance: 'shaded' },
				{ id: 't3-2', title: 'Implementation', startDate: '2026-03-01', endDate: '2026-03-10', color: '#1d4ed8', appearance: 'filled' },
				{ id: 't3-3', title: 'Production Fixes', startDate: '2026-03-12', endDate: '2026-03-20', color: '#047857', appearance: 'bordered' }
			]
		},
		{
			id: 12,
			resource: 'Bob (Backend)',
			parentId: 100,
			type: 'backend',
			tasks: [
				{ id: 't-pre', title: 'Pre-Planning', startDate: '2026-02-15', endDate: '2026-02-28', color: '#475569', appearance: 'dashed' },
				{ id: 't4', title: 'API Design', startDate: '2026-03-01', endDate: '2026-03-04', color: '#047857', type: 'backend' },
				{ id: 't4-2', title: 'DB Prototyping', startDate: '2026-03-05', endDate: '2026-03-10', color: '#065f46', type: 'backend' },
				{ id: 't4-v2', title: 'v2 Architecture', startDate: '2026-06-01', endDate: '2026-06-15', color: '#059669', appearance: 'bordered' },
				{ id: 't-post', title: 'Post-Release Fixes', startDate: '2026-03-12', endDate: '2026-03-20', color: '#b91c1c', appearance: 'shaded' }
			]
		},
		{
			id: 14,
			resource: 'Quality Assurance',
			parentId: 100,
			tasks: [
				{ id: 'qa-1', title: 'Unit Tests', startDate: '2026-03-15', endDate: '2026-03-25', color: '#6d28d9', appearance: 'dashed' },
				{ id: 'qa-far', title: 'Annual Audit', startDate: '2026-05-10', endDate: '2026-05-20', color: '#6d28d9', appearance: 'filled' }
			]
		},
		{
			id: 10,
			resource: 'Executive Board',
			parentId: null,
			tasks: [
				{ id: 'exec-jan', title: 'Q1 Review', startDate: '2026-01-10', endDate: '2026-01-20', color: '#000', appearance: 'shaded' },
				{ id: 'exec-dec', title: 'Strategic Planning', startDate: '2026-11-15', endDate: '2026-12-15', color: '#000', appearance: 'bordered' }
			]
		},
		{
			id: 13,
			resource: 'Charlie (DevOps)',
			parentId: 100,
			type: 'devops',
			tasks: [
				{ id: 't13-1', title: 'CI/CD Pipeline', startDate: '2026-03-02', endDate: '2026-03-05', color: '#b45309', type: 'devops' },
				{ id: 't13-2', title: 'Cloud Setup', startDate: '2026-03-06', endDate: '2026-03-09', color: '#92400e', type: 'devops' }
			]
		},
		{ id: 2, resource: 'Design Department', parentId: null, tasks: [] },
		{
			id: 21,
			resource: 'Dan (UX)',
			parentId: 2,
			type: 'ux',
			tasks: [
				{ id: 't5', title: 'User Research', startDate: '2026-03-01', endDate: '2026-03-04', color: '#be185d', type: 'ux' },
				{ id: 't5-2', title: 'Wireframes', startDate: '2026-03-05', endDate: '2026-03-10', color: '#9d174d', type: 'ux' }
			]
		},
		{
			id: 22,
			resource: 'Eve (Visual Design)',
			parentId: 2,
			type: 'ui',
			tasks: [
				{ id: 't6', title: 'Style Guide', startDate: '2026-03-01', endDate: '2026-03-06', color: '#6d28d9', type: 'ui' },
				{ id: 't6-2', title: 'Mockups', startDate: '2026-03-07', endDate: '2026-03-10', color: '#5b21b6', type: 'ui' }
			]
		},
		{ id: 3, resource: 'Marketing Department', parentId: null, tasks: [] },
		{
			id: 31,
			resource: 'Frank (Content)',
			parentId: 3,
			tasks: [
				{ id: 't31-1', title: 'Copywriting', startDate: '2026-03-02', endDate: '2026-03-05', color: '#b91c1c', appearance: 'dashed' },
				{ id: 't31-2', title: 'SEO Review', startDate: '2026-03-06', endDate: '2026-03-08', color: '#991b1b', appearance: 'shaded' }
			]
		},
		{
			id: 32,
			resource: 'Grace (Social Media)',
			parentId: 3,
			tasks: [
				{ id: 't32-1', title: 'Campaign Setup', startDate: '2026-03-01', endDate: '2026-03-04', color: '#06b6d4' },
				{ id: 't32-2', title: 'Ad Creative', startDate: '2026-03-05', endDate: '2026-03-09', color: '#22d3ee' }
			]
		},
		{
			id: 5,
			resource: 'Project Lifecycle',
			parentId: null,
			tasks: [
				{ id: 'ext-1', title: 'Prep Phase', startDate: '2026-02-15', endDate: '2026-02-28', color: '#64748b', appearance: 'dashed' },
				{ id: 'ext-2', title: 'Active Phase', startDate: '2026-03-01', endDate: '2026-03-10', color: '#3b82f6', appearance: 'filled' },
				{ id: 'ext-3', title: 'Review Phase', startDate: '2026-03-12', endDate: '2026-03-25', color: '#10b981', appearance: 'shaded' },
				{ id: 'ext-4', title: 'Post-Mortem', startDate: '2026-10-01', endDate: '2026-10-15', color: '#64748b', appearance: 'dashed' }
			]
		},
		{
			id: 15,
			resource: 'External Contractors',
			parentId: null,
			tasks: [
				{ id: 'cont-0', title: 'Q1 Review', startDate: '2026-01-15', endDate: '2026-01-25', color: '#f59e0b', appearance: 'dashed' },
				{ id: 'cont-1', title: 'Audit A', startDate: '2026-04-05', endDate: '2026-04-10', color: '#f59e0b', appearance: 'filled' },
				{ id: 'cont-2', title: 'Audit B', startDate: '2026-05-12', endDate: '2026-05-18', color: '#f59e0b', appearance: 'bordered' },
				{ id: 'cont-3', title: 'Final Report', startDate: '2026-06-20', endDate: '2026-06-30', color: '#f59e0b', appearance: 'dashed' },
				{ id: 'cont-sep', title: 'Follow-up', startDate: '2026-09-05', endDate: '2026-09-12', color: '#fbbf24', appearance: 'shaded' }
			]
		},
		{
			id: 16,
			resource: 'Legal & Compliance',
			parentId: null,
			tasks: [
				{ id: 'leg-q1', title: 'Jan Filing', startDate: '2026-01-05', endDate: '2026-01-15', color: '#475569', appearance: 'shaded' },
				{ id: 'leg-q2', title: 'April Filing', startDate: '2026-04-05', endDate: '2026-04-15', color: '#475569', appearance: 'bordered' },
				{ id: 'leg-q3', title: 'July Audit', startDate: '2026-07-10', endDate: '2026-07-25', color: '#475569', appearance: 'filled' },
				{ id: 'leg-q4', title: 'Oct Filing', startDate: '2026-10-05', endDate: '2026-10-15', color: '#475569', appearance: 'dashed' }
			]
		},
		{
			id: 17,
			resource: 'R&D Lab',
			parentId: null,
			tasks: Array.from({ length: 12 }, (_, i) => ({
				id: `rd-${i}`,
				title: `Sprint ${i + 1}`,
				startDate: `2026-${String(i + 1).padStart(2, '0')}-01`,
				endDate: `2026-${String(i + 1).padStart(2, '0')}-05`,
				color: `hsl(${i * 30}, 50%, 45%)`,
				appearance: 'bordered'
			}))
		}
	]
}

export const generateNumericData = () => {
	return [
		{ id: 1, resource: 'Assembly Line A', parentId: null, tasks: [] },
		{
			id: 101,
			resource: 'Robot 1 (Welding)',
			parentId: 1,
			tasks: [
				{ id: 'n-pre', title: 'Pre-Weld Prep', startDate: -30, endDate: 5, color: '#64748b', appearance: 'dashed' },
				{ id: 'n1', title: 'Weld Phase 1', startDate: 10, endDate: 25, color: '#10b981', appearance: 'shaded' },
				{ id: 'n2', title: 'Weld Phase 2', startDate: 30, endDate: 55, color: '#6366f1', appearance: 'bordered' },
				{ id: 'n3', title: 'Weld Phase 3', startDate: 60, endDate: 90, color: '#34d399', appearance: 'filled' },
				{ id: 'n-post', title: 'Inspection', startDate: 105, endDate: 130, color: '#f59e0b', appearance: 'shaded' }
			]
		},
		{
			id: 102,
			resource: 'Robot 2 (Painting)',
			parentId: 1,
			tasks: [
				{ id: 'n4', title: 'Surface Prep', startDate: 5, endDate: 15, color: '#f59e0b' },
				{ id: 'n5', title: 'Base Coat', startDate: 20, endDate: 45, color: '#fbbf24' },
				{ id: 'n6', title: 'Clear Coat', startDate: 50, endDate: 80, color: '#fcd34d' }
			]
		},
		{ id: 2, resource: 'Packaging Line B', parentId: null, tasks: [] },
		{
			id: 201,
			resource: 'Labeler X1',
			parentId: 2,
			tasks: [
				{ id: 'n7', title: 'Calibration', startDate: 0, endDate: 20, color: '#ec4899' },
				{ id: 'n8', title: 'Batch Alpha', startDate: 25, endDate: 60, color: '#f472b6' }
			]
		},
		{
			id: 202,
			resource: 'Sealer Y2',
			parentId: 2,
			tasks: [
				{ id: 'n9', title: 'Warm up', startDate: 10, endDate: 30, color: '#8b5cf6' },
				{ id: 'n10', title: 'Sealing OP', startDate: 35, endDate: 75, color: '#a78bfa' }
			]
		},
		{ id: 4, resource: 'Logistics Center', parentId: null, tasks: [] },
		{
			id: 401,
			resource: 'Conveyor 1',
			parentId: 4,
			tasks: [
				{ id: 'n11', title: 'Sort Batch 1', startDate: 5, endDate: 35, color: '#14b8a6' },
				{ id: 'n12', title: 'Sort Batch 2', startDate: 40, endDate: 70, color: '#0694a2' }
			]
		},
		{
			id: 402,
			resource: 'Forklift 3',
			parentId: 4,
			tasks: [
				{ id: 'n13', title: 'Unload A', startDate: 0, endDate: 15, color: '#d946ef' },
				{ id: 'n14', title: 'Unload B', startDate: 20, endDate: 50, color: '#c026d3' },
				{ id: 'n15', title: 'Unload C', startDate: 55, endDate: 85, color: '#a21caf' }
			]
		},
		{
			id: 5,
			resource: 'Manual Line C',
			parentId: null,
			tasks: [
				{ id: 'n-back', title: 'Pre-Shift', startDate: -50, endDate: -10, color: '#64748b', appearance: 'dashed' },
				{ id: 'n-main', title: 'Main Shift', startDate: 10, endDate: 90, color: '#3b82f6', appearance: 'filled' },
				{ id: 'n-over', title: 'Overtime', startDate: 110, endDate: 150, color: '#10b981', appearance: 'shaded' }
			]
		},
		{
			id: 7,
			resource: 'Automated Line D',
			parentId: null,
			tasks: [
				{ id: 'n-far-1', title: 'Future Batch X', startDate: 400, endDate: 450, color: '#f59e0b', appearance: 'filled' },
				{ id: 'n-far-2', title: 'Maintenance Window', startDate: 550, endDate: 650, color: '#ef4444', appearance: 'dashed' }
			]
		},
		{
			id: 8,
			resource: 'Manual Line E',
			parentId: null,
			tasks: [
				{ id: 'n-long', title: 'Annual Campaign', startDate: -200, endDate: 800, color: '#14b8a6', appearance: 'shaded' }
			]
		},
		{
			id: 20,
			resource: 'Assembly Line F',
			parentId: null,
			tasks: [
				{ id: 'nf-pre', title: 'Ancient Log', startDate: -2500, endDate: -2300, color: '#4f46e5', appearance: 'shaded' },
				{ id: 'nf-1', title: 'Legacy Run A', startDate: -1200, endDate: -1100, color: '#6366f1', appearance: 'filled' },
				{ id: 'nf-1b', title: 'Legacy Run B', startDate: -1000, endDate: -900, color: '#818cf8', appearance: 'bordered' },
				{ id: 'nf-2', title: 'Legacy Run C', startDate: -800, endDate: -600, color: '#6366f1', appearance: 'dashed' },
				{ id: 'nf-3', title: 'Legacy Run D', startDate: -400, endDate: -200, color: '#a5b4fc', appearance: 'shaded' }
			]
		},
		{
			id: 21,
			resource: 'Testing Zone G',
			parentId: null,
			tasks: [
				{ id: 'ng-1', title: 'Future Stress 1', startDate: 2000, endDate: 2200, color: '#ec4899', appearance: 'bordered' },
				{ id: 'ng-2', title: 'Future Stress 2', startDate: 3500, endDate: 3800, color: '#ec4899', appearance: 'shaded' }
			]
		},
		{
			id: 22,
			resource: 'Buffer Zone H',
			parentId: null,
			tasks: [
				{ id: 'nh-1', title: 'Eternal Process', startDate: -5000, endDate: 5000, color: '#000', appearance: 'bordered' }
			]
		}
	]
}

export type TGanttExampleTask = {
	id: string
	title: string
	startDate: string | number
	endDate: string | number
	color: string
	appearance: 'filled' | 'bordered' | 'dashed' | 'shaded'
}

export type TGanttExampleResource = {
	id: number
	parentId: number | null
	resource: string
	capacity: string
	tasks: TGanttExampleTask[]
}

export const generateVirtualGanttData = (): TGanttExampleResource[] => {
	const data: TGanttExampleResource[] = []
	const departments = ['Engineering', 'Product', 'Operations', 'Quality Assurance', 'Infrastructure', 'Security', 'Design', 'Data Science', 'DevOps', 'Mobile']
	const colors = ['#1d4ed8', '#047857', '#b45309', '#6d28d9', '#be185d', '#0e7490', '#475569']
	const appearances: Array<'filled' | 'bordered' | 'dashed' | 'shaded'> = ['filled', 'bordered', 'dashed', 'shaded']

	let idCounter = 1

	for (let d = 0; d < departments.length; d++) {
		const deptId = idCounter++
		data.push({
			id: deptId,
			parentId: null,
			resource: `${departments[d]} Division`,
			capacity: `${10 + (d % 5) * 5} FTE`,
			tasks: [
				{
					id: `dept-sprint-${deptId}`,
					title: `Sprint ${d + 1} Milestone`,
					startDate: '2026-03-01',
					endDate: '2026-03-15',
					color: colors[d % colors.length],
					appearance: 'shaded'
				}
			]
		})

		for (let r = 1; r <= 49; r++) {
			const resId = idCounter++
			const startDay = 1 + ((r * 3 + d) % 20)
			const duration = 3 + ((r * 2) % 7)
			const endDay = Math.min(30, startDay + duration)
			const pad = (n: number) => String(n).padStart(2, '0')

			data.push({
				id: resId,
				parentId: deptId,
				resource: `${departments[d]} Unit ${r}`,
				capacity: `${1 + (r % 3)} FTE`,
				tasks: [
					{
						id: `task-${resId}-1`,
						title: `Sprint Task ${resId}`,
						startDate: `2026-03-${pad(startDay)}`,
						endDate: `2026-03-${pad(endDay)}`,
						color: colors[(r + d) % colors.length],
						appearance: appearances[r % appearances.length]
					}
				]
			})
		}
	}
	return data
}

export const ENCRYPTED_GANTT_RESOURCES = [
	{
		id: 1,
		parentId: null,
		resource: 'Operation Aegis Shield',
		department: 'Defense Command',
		budget: '$15,000,000',
		type: 'project',
		tasks: [
			{ id: 'task-e-1', title: 'Phase 1: Architecture Review', startDate: '2026-03-01', endDate: '2026-03-05', color: '#4338ca', appearance: 'solid' }
		]
	},
	{
		id: 2,
		parentId: 1,
		resource: 'Cryptographic Core Team',
		department: 'Information Assurance',
		budget: '$4,500,000',
		type: 'resource',
		tasks: [
			{ id: 'task-e-2', title: 'AES-GCM Zero-Trust Migration', startDate: '2026-03-04', endDate: '2026-03-10', color: '#047857', appearance: 'solid' }
		]
	},
	{
		id: 3,
		parentId: 1,
		resource: 'Penetration Testing Taskforce',
		department: 'Red Team Ops',
		budget: '$2,800,000',
		type: 'resource',
		tasks: [
			{ id: 'task-e-3', title: 'Fuzzing & Formal Verification', startDate: '2026-03-08', endDate: '2026-03-14', color: '#b45309', appearance: 'striped' }
		]
	},
	{
		id: 4,
		parentId: null,
		resource: 'Project Hyperion Mesh',
		department: 'Advanced Research',
		budget: '$22,000,000',
		type: 'project',
		tasks: [
			{ id: 'task-e-4', title: 'Satellite Comms Handshake', startDate: '2026-03-02', endDate: '2026-03-12', color: '#be185d', appearance: 'solid' }
		]
	}
]

