import type { IDataSort } from '@katlux/providers'

export const DATATABLE_DEFAULT_SORT: IDataSort[] = [
	{ field: 'name', direction: 'asc' },
	{ field: 'id', direction: 'asc' }
]

export function generateVirtualDatatableRows() {
	return Array.from({ length: 10000 }, (_, i) => ({
		id: i + 1,
		name: `User ${i + 1}`,
		email: `user${i + 1}@enterprise.org`,
		role: i % 3 === 0 ? 'Admin' : i % 3 === 1 ? 'Editor' : 'Viewer',
		city: ['New York', 'London', 'Tokyo', 'Berlin', 'Paris'][i % 5]
	}))
}

export function generateEncryptedEmployeeRows() {
	const names = ['Elena Rostova', 'Marcus Vance', 'Sarah Jenkins', 'David Chen', 'Amina Diallo', 'Lucas Meyer', 'Chloe Martin', 'Kenji Sato', 'Ingrid Lindholm', 'Carlos Santana']
	const roles = ['Security Analyst', 'Cryptographer', 'Lead Architect', 'DevOps Engineer', 'Compliance Officer']
	const departments = ['Infosec', 'Core Engineering', 'Infrastructure', 'Risk & Audit', 'Identity & Access']

	return Array.from({ length: 100 }, (_, i) => ({
		id: i + 1,
		name: `${names[i % 10]} (#${i + 1})`,
		role: roles[i % 5],
		department: departments[i % 5],
		salary: `$${(85000 + (i * 1250)).toLocaleString()}`,
		secretCode: `SEC-KTX-${String(i + 1).padStart(4, '0')}-${(1000 + i * 37) % 9999}`
	}))
}

