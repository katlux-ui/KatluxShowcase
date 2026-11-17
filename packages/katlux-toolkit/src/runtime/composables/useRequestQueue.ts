import { shallowRef, ref, onScopeDispose } from 'vue'
import { RequestQueue, type IQueuedOperation, type IDeadLetterItem } from '@katlux/providers'

/**
 * useRequestQueue
 *
 * Idiomatic Vue 3 composable bridge for Katlux RequestQueue.
 * Connects the pure framework-agnostic RequestQueue state to Vue 3 reactive refs.
 */
export function useRequestQueue() {
	const queue = shallowRef<IQueuedOperation[]>([...RequestQueue.queue])
	const deadLetterQueue = shallowRef<IDeadLetterItem[]>([...RequestQueue.deadLetterQueue])
	const isFlushing = ref<boolean>(RequestQueue.isFlushing)

	const sync = () => {
		queue.value = [...RequestQueue.queue]
		deadLetterQueue.value = [...RequestQueue.deadLetterQueue]
		isFlushing.value = RequestQueue.isFlushing
	}

	const unsubscribe = RequestQueue.subscribe(sync)
	try {
		onScopeDispose(unsubscribe)
	} catch {
		// Outside effect scope
	}

	return {
		queue,
		deadLetterQueue,
		isFlushing,
		init: RequestQueue.init.bind(RequestQueue),
		setStorageBackend: RequestQueue.setStorageBackend.bind(RequestQueue),
		enqueue: RequestQueue.enqueue.bind(RequestQueue),
		flushAll: RequestQueue.flushAll.bind(RequestQueue),
		flushOne: RequestQueue.flushOne.bind(RequestQueue),
		retryOne: RequestQueue.retryOne.bind(RequestQueue),
		discard: RequestQueue.discard.bind(RequestQueue),
		reorder: RequestQueue.reorder.bind(RequestQueue),
		getQueue: RequestQueue.getQueue.bind(RequestQueue),
		getDeadLetterQueue: RequestQueue.getDeadLetterQueue.bind(RequestQueue),
		onDeadLetter: RequestQueue.onDeadLetter.bind(RequestQueue),
		onFlushComplete: RequestQueue.onFlushComplete.bind(RequestQueue),
		onNetworkError: RequestQueue.onNetworkError.bind(RequestQueue),
		setCipherResolver: RequestQueue.setCipherResolver.bind(RequestQueue),
		setCipherProvider: RequestQueue.setCipherProvider.bind(RequestQueue),
	}
}
