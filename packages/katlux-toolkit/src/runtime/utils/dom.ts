import { isRef } from 'vue'
import type {
	IComponentInstanceLike,
	IVNodeLike,
	MeasurableAndFocusableElement
} from '@katlux/toolkit/types'

export type { MeasurableAndFocusableElement, DomTargetLike } from '@katlux/toolkit/types'

function collectVNodeElements(vnode: IVNodeLike | null | undefined, out: Element[]): void {
	if (!vnode) return

	// Prefer bounded DOM sibling walk when Vue provides both fragment start (`el`) and end (`anchor`)
	if (vnode.el && vnode.anchor && vnode.el.parentNode && vnode.el.parentNode === vnode.anchor.parentNode) {
		let cur: Node | null = vnode.el
		while (cur) {
			if (cur.nodeType === 1) {
				out.push(cur as Element)
			}
			if (cur === vnode.anchor) break
			cur = cur.nextSibling
		}
		return
	}

	if (vnode.el && vnode.el.nodeType === 1) {
		out.push(vnode.el as Element)
		return
	}

	if (vnode.component?.subTree) {
		collectVNodeElements(vnode.component.subTree, out)
		return
	}

	if (Array.isArray(vnode.children)) {
		for (const child of vnode.children) {
			if (child && typeof child === 'object') {
				collectVNodeElements(child as IVNodeLike, out)
			}
		}
	}
}

/**
 * Resolves one or more rendered DOM `Element` nodes from a Vue template ref,
 * `ComponentPublicInstance` (including multi-root fragment components), or raw `Node`/`Element`.
 */
export function resolveElements(target: unknown): Element[] {
	const raw: unknown = isRef(target) ? target.value : target
	if (!raw) return []

	if (Array.isArray(raw)) {
		const collected: Element[] = []
		for (const item of raw) {
			collected.push(...resolveElements(item))
		}
		return collected
	}

	if (typeof Element !== 'undefined' && raw instanceof Element) {
		return [raw]
	}

	if (typeof Node !== 'undefined' && raw instanceof Node) {
		return raw.nodeType === 1 ? [raw as Element] : []
	}

	if (typeof raw === 'object') {
		const obj = raw as IComponentInstanceLike
		if (obj.$el) {
			if (obj.$el.nodeType === 1) {
				return [obj.$el as Element]
			}
			if (obj.$?.subTree) {
				const out: Element[] = []
				collectVNodeElements(obj.$.subTree, out)
				if (out.length > 0) return out
			}
		}
		if (obj.$?.subTree) {
			const out: Element[] = []
			collectVNodeElements(obj.$.subTree, out)
			if (out.length > 0) return out
		}
	}

	return []
}

/**
 * Resolves a single DOM `Element` (or test mock exposing DOM measurement/event methods)
 * from a ref, `ComponentPublicInstance` (single-root or fragment), or element.
 */
export function resolveElement<T extends Element = MeasurableAndFocusableElement>(target: unknown): T | null {
	const raw: unknown = isRef(target) ? target.value : target
	if (!raw) return null

	if (typeof raw === 'object' && 'getBoundingClientRect' in raw && typeof (raw as { getBoundingClientRect?: unknown }).getBoundingClientRect === 'function' && !('$el' in raw)) {
		return raw as T
	}

	const elements = resolveElements(raw)
	if (elements.length > 0) {
		return elements[0] as T
	}

	return null
}

/**
 * Focuses a component instance (via exposed `focus()` contract) or a DOM element
 * (including multi-root fragment components), returning `true` when a target was focused.
 */
export function focusTarget(target: unknown): boolean {
	const raw: unknown = isRef(target) ? target.value : target
	if (!raw) return false

	// Component instances / plain focus mocks expose .focus(); DOM nodes still use the
	// focusability check below so a non-focusable wrapper delegates to its inner control.
	const isDomNode = typeof Node !== 'undefined' && raw instanceof Node
	if (!isDomNode && (typeof raw === 'object' || typeof raw === 'function') && typeof (raw as { focus?: unknown }).focus === 'function') {
		;(raw as { focus: () => void }).focus()
		return true
	}

	const elements = resolveElements(raw)
	for (const el of elements) {
		const focusableEl = el as MeasurableAndFocusableElement
		if (
			typeof focusableEl.focus === 'function' &&
			(focusableEl.matches?.('input, select, textarea, button, a[href], [tabindex]:not([tabindex="-1"])') ||
				(typeof focusableEl.tabIndex === 'number' && focusableEl.tabIndex >= 0))
		) {
			focusableEl.focus()
			return true
		}
		const nested = el.querySelector?.<MeasurableAndFocusableElement>(
			'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
		)
		if (nested && typeof nested.focus === 'function') {
			nested.focus()
			return true
		}
	}

	if (elements.length > 0 && typeof (elements[0] as MeasurableAndFocusableElement).focus === 'function') {
		;(elements[0] as MeasurableAndFocusableElement).focus?.()
		return true
	}

	return false
}

/**
 * Resolves the `<Teleport>` target for floating overlays (`KDropdown`, `KContextMenu`)
 * when rendered inside a `KModal`, falling back safely to `'body'` if a custom modal
 * preset does not mount a portal host element with `modalPortalId`.
 */
export function resolveModalTeleportTarget(
	explicitTeleportTo: string | undefined,
	modalPortalId: unknown
): string {
	if (explicitTeleportTo) return explicitTeleportTo

	const resolvedId: unknown = isRef(modalPortalId) ? modalPortalId.value : modalPortalId
	if (typeof resolvedId === 'string' && resolvedId.length > 0) {
		if (typeof document !== 'undefined') {
			if (document.getElementById(resolvedId)) {
				const escapedId =
					typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
						? CSS.escape(resolvedId)
						: resolvedId
				return `#${escapedId}`
			}
			// Custom KModal preset did not render a portal host with `modalId`: fall back to body
			// instead of returning a non-existent selector that would break <Teleport>.
			return 'body'
		}
		return 'body'
	}

	return 'body'
}
