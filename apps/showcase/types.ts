import type { IKeyPin } from '@katlux/providers'

export interface IKeyPinRecord extends IKeyPin {
	publicKeyPem?: string
	metadata?: Record<string, unknown>
}

export interface IAuditLog {
	time: string
	action: string
	detail: string
	type: 'info' | 'success' | 'danger'
}

export interface IAuditStatus {
	status: string
	message: string
	timestamp: string
	type: 'status-success' | 'status-danger' | 'status-warning'
}
