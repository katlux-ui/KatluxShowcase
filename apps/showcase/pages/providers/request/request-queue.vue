<template lang="pug">
h1 Request Queue (Offline & PWA Support)
p.api-description The RequestQueue manages persistent offline mutations, FIFO flushing, and dead-letter error handling. It allows PWA applications to operate seamlessly offline and process enqueued mutations sequentially or manually when online.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer
			template(#showcase)
				KGrid(direction="column" gap="md")
					KPanel
						template(#header) Queue Operations & Controls
						KGrid(gap="sm" wrap="wrap")
							KButton(type="primary" size="small" @click="enqueueSampleMutation") Enqueue Mutation
							KButton(type="success" size="small" :disabled="pendingQueue.length === 0 || isFlushing" @click="flushAll") Flush All (FIFO)
							KButton(type="warning" size="small" @click="enqueueFailingMutation") Enqueue 500 Failure
							KButton(type="light" size="small" @click="clearAll") Clear Queue

					KPanel
						template(#header) Pending Queue ({{ pendingQueue.length }})
						p.api-description Operations waiting to be flushed to the server in FIFO order.
						div(v-if="pendingQueue.length === 0")
							p.text-muted No pending queue operations. Click "Enqueue Mutation" to add item.
						div(v-else)
							table.api-table
								thead
									tr
										th Label
										th Method
										th URL
										th Tags
										th Attempts
										th Actions
								tbody
									tr(v-for="item in pendingQueue" :key="item.id")
										td {{ item.label || item.id }}
										td #[code {{ item.method }}]
										td {{ item.url }}
										td
											span.tag-badge(v-for="tag in item.tags" :key="tag") {{ tag }}
										td {{ item.flushAttempts }}
										td
											KGrid(gap="xs")
												KButton(type="primary" size="small" @click="flushOne(item.id)") Flush
												KButton(type="danger" size="small" @click="discard(item.id)") Discard

					KPanel
						template(#header) Dead-Letter Queue ({{ deadLetterQueue.length }})
						p.api-description Operations that encountered permanent server errors (4xx/5xx). Kept isolated until manually retried or discarded.
						div(v-if="deadLetterQueue.length === 0")
							p.text-muted No dead-letter items.
						div(v-else)
							table.api-table
								thead
									tr
										th Label
										th Error
										th HTTP Status
										th Failed At
										th Actions
								tbody
									tr(v-for="item in deadLetterQueue" :key="item.id")
										td {{ item.label || item.id }}
										td.text-danger {{ item.lastError }}
										td #[code {{ item.httpStatus || 'N/A' }}]
										td {{ new Date(item.failedAt).toLocaleTimeString() }}
										td
											KGrid(gap="xs")
												KButton(type="warning" size="small" @click="retryOne(item.id)") Retry (Front)
												KButton(type="danger" size="small" @click="discard(item.id)") Discard

			template(#code)
				CodeBlock
					pre.
						import { RequestQueue, EQueueStorage, RequestProviderRegistry } from '@katlux/providers'

						// 1. Initialize queue with storage backend
						RequestQueue.setStorageBackend(EQueueStorage.IndexedDB)
						await RequestQueue.init()

						// 2. Enqueue mutation
						await RequestQueue.enqueue({
						  url: '/api/v1/invoices',
						  method: 'POST',
						  options: { method: 'POST', body: { customerId: 42, amount: 150.00 } },
						  tags: ['invoices'],
						  label: 'Create Invoice 1004'
						})

						// 3. Reactive state bindings
						const pendingQueue = RequestQueue.queue
						const deadLetters  = RequestQueue.deadLetterQueue
						const isFlushing   = RequestQueue.isFlushing

						// 4. Flush queued operations
						await RequestQueue.flushAll() // Stops on error, updates registry on success

						// 5. Manual queue operations
						await RequestQueue.flushOne(id)    // Flush single item
						await RequestQueue.retryOne(id)    // Move dead-letter back to pending (front)
						await RequestQueue.discard(id)     // Permanently delete item
						RequestQueue.reorder([id3, id1, id2]) // Reorder pending queue

	KTabItem(title="API Reference")
		KGrid(direction="column" gap="md")
			KPanel
				template(#header) Reactive State Properties
				table.api-table
					thead
						tr
							th Property
							th Type
							th Description
					tbody
						tr
							td RequestQueue.queue
							td Ref(IQueuedOperation[])
							td Reactive array of pending queued mutations waiting for flush.
						tr
							td RequestQueue.deadLetterQueue
							td Ref(IDeadLetterItem[])
							td Reactive array of permanently failed (4xx/5xx) operations.
						tr
							td RequestQueue.isFlushing
							td Ref(boolean)
							td Reactive boolean indicator of active flush state.

			KPanel
				template(#header) Static Methods
				table.api-table
					thead
						tr
							th Method
							th Parameters
							th Description
					tbody
						tr
							td init
							td () => Promise
							td Initializes the chosen storage backend and loads persisted queue state.
						tr
							td setStorageBackend
							td (type: EQueueStorage)
							td Sets storage engine (IndexedDB, LocalStorage, Memory).
						tr
							td enqueue
							td (item: IQueuedOperationInput)
							td Enqueues a mutation operation. Returns generated item ID.
						tr
							td flushAll
							td (options?: { tag?: string })
							td Flushes queued operations in FIFO order. Stops on first error.
						tr
							td flushOne
							td (id: string)
							td Immediately dispatches a specific queued item by ID.
						tr
							td retryOne
							td (id: string)
							td Moves a dead-letter item to the FRONT of the pending queue.
						tr
							td discard
							td (id: string)
							td Permanently removes an item from pending or dead-letter queue.
						tr
							td reorder
							td (ids: string[])
							td Reorders pending queue operations according to the provided ID array.
</template>

<script lang="ts" setup>
import { onMounted } from 'vue'
import { RequestQueue, EQueueStorage } from '@katlux/providers'

const pendingQueue    = RequestQueue.queue
const deadLetterQueue = RequestQueue.deadLetterQueue
const isFlushing      = RequestQueue.isFlushing

onMounted(async () => {
	RequestQueue.setStorageBackend(EQueueStorage.Memory)
	await RequestQueue.init()
})

let itemCounter = 1

const enqueueSampleMutation = async () => {
	await RequestQueue.enqueue({
		url: `/api/v1/invoices/${itemCounter}`,
		method: 'POST',
		options: { method: 'POST', body: { amount: 100 * itemCounter } },
		tags: ['invoices'],
		label: `Create Invoice #${1000 + itemCounter}`
	})
	itemCounter++
}

const enqueueFailingMutation = async () => {
	await RequestQueue.enqueue({
		url: '/api/v1/fail-test',
		method: 'POST',
		options: { method: 'POST', body: { fail: true } },
		tags: ['invoices'],
		label: `Failing Operation #${itemCounter}`
	})
	itemCounter++
}

const flushAll = async () => {
	await RequestQueue.flushAll()
}

const flushOne = async (id: string) => {
	await RequestQueue.flushOne(id)
}

const retryOne = async (id: string) => {
	await RequestQueue.retryOne(id)
}

const discard = async (id: string) => {
	await RequestQueue.discard(id)
}

const clearAll = async () => {
	for (const item of [...pendingQueue.value]) {
		await RequestQueue.discard(item.id)
	}
	for (const item of [...deadLetterQueue.value]) {
		await RequestQueue.discard(item.id)
	}
}

definePageMeta({})
</script>

<style lang="scss" scoped>
.tag-badge {
	display: inline-block;
	padding: 0.15rem 0.4rem;
	font-size: 0.75rem;
	border-radius: 4px;
	background: var(--neutral-200, #e5e7eb);
	color: var(--font-color-primary, #111827);
	margin-right: 0.25rem;
}
.text-muted {
	color: var(--font-color-secondary, #6b7280);
	font-size: 0.9rem;
}
.text-danger {
	color: var(--danger-500, #ef4444);
	font-weight: 500;
}
</style>
