export const VIRTUAL_FULL_STUBS = {
	KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
	KLoader: { template: '<div class="k-loader-stub" />' },
	KCheckbox: { template: '<input type="checkbox" />' },
	KTooltip: { template: '<div><slot /></div>' },
	KButton: { template: '<button><slot /></button>' },
	KIcon: { template: '<i />' },
	KBulkActions: { template: '<div class="k-bulk-actions-stub" />' },
	KPagination: { template: '<div class="k-pagination-stub" />' }
}

export const VIRTUAL_MINIMAL_STUBS = {
	KGrid: { template: '<div><slot /></div>' },
	KLoader: true,
	KCheckbox: true,
	KPagination: true
}

export const generateVirtualUsers = (count: number) => {
	return Array.from({ length: count }, (_, i) => ({
		id: i + 1,
		name: `User ${i + 1}`,
		email: `user${i + 1}@example.com`,
		role: i % 2 === 0 ? 'Admin' : 'Member'
	}))
}

