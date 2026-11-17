import { unref, type ObjectDirective, type DirectiveBinding, type ComponentPublicInstance, type Ref } from 'vue'
import { resolveElements } from '../utils/dom'

interface ClickOutsideBinding extends DirectiveBinding {
  value: (event: Event) => void
}

type ExtraInsideTarget =
  | string
  | Node
  | HTMLElement
  | Ref<unknown>
  | ComponentPublicInstance
  | { $el?: unknown }
  | ((target: HTMLElement) => boolean);

interface ClickOutsideOptions {
  handler: (event: Event) => void;
  extraInside?: ExtraInsideTarget | ExtraInsideTarget[];
}

function isNodeOrPathMatch(node: Node | null | undefined, target: EventTarget | null, path: EventTarget[]): boolean {
  if (!node) return false;
  if (path.includes(node)) return true;
  if (node === target) return true;
  return target instanceof Node ? node.contains(target) : false;
}

function matchesExtraInside(
  extraInside: ExtraInsideTarget | ExtraInsideTarget[] | undefined,
  target: HTMLElement,
  path: EventTarget[]
): boolean {
  if (!extraInside) return false;
  const entries = Array.isArray(extraInside) ? extraInside : [extraInside];

  for (const rawEntry of entries) {
    const entry = unref(rawEntry as any);
    if (!entry) continue;
    if (typeof entry === 'string') {
      if (typeof document !== 'undefined') {
        const extraEls = document.querySelectorAll(entry);
        for (const extraEl of extraEls) {
          if (isNodeOrPathMatch(extraEl, target, path)) return true;
        }
      }
    } else if (typeof entry === 'function') {
      if (entry(target)) return true;
    } else {
      const elements = resolveElements(entry);
      for (const resolved of elements) {
        if (isNodeOrPathMatch(resolved, target, path)) return true;
      }
      if (elements.length === 0) {
        const resolved = typeof entry === 'object' && '$el' in entry ? entry.$el : entry;
        if (resolved instanceof Node && isNodeOrPathMatch(resolved, target, path)) return true;
      }
    }
  }

  return false;
}

export const clickOutside: ObjectDirective = {
  // Handle SSR by providing empty props
  getSSRProps() {
    return {}
  },
  
  // Only run on client side
  mounted(el: HTMLElement, binding: DirectiveBinding) {
    // Skip if not on client side
    if (typeof window === 'undefined') return
    el._clickOutsideBinding = binding
    
    el._clickOutside = (event: Event) => {
      const currentBinding = el._clickOutsideBinding
      if (!currentBinding || !currentBinding.value) return

      const target = event.target as HTMLElement;
      const path = typeof event.composedPath === 'function' ? event.composedPath() : [];

      // Check event path first so DOM mutations during the event don't misclassify detached nodes
      if (isNodeOrPathMatch(el, target, path)) return;

      // Support for extra 'inside' area(s)
      let handler: (event: Event) => void;
      let extraInside: ClickOutsideOptions['extraInside'];
      const value = currentBinding.value;
      if (typeof value === 'function') {
        handler = value;
      } else if (value && typeof value === 'object' && typeof value.handler === 'function') {
        handler = value.handler;
        extraInside = value.extraInside;
      } else {
        return;
      }

      if (matchesExtraInside(extraInside, target, path)) return;

      // If we get here, the click was truly outside
      handler(event);
    };
    document.addEventListener('click', el._clickOutside, true);
    document.addEventListener('contextmenu', el._clickOutside, true);
  },

  updated(el: HTMLElement, binding: DirectiveBinding) {
    el._clickOutsideBinding = binding
  },

  unmounted(el: HTMLElement) {
    // Remove event listener when component is unmounted
    if (el._clickOutside) {
      document.removeEventListener('click', el._clickOutside, true)
      document.removeEventListener('contextmenu', el._clickOutside, true)
      delete el._clickOutside
      delete el._clickOutsideBinding
    }
  }
}

// Extend HTMLElement interface to include our custom property
declare global {
  interface HTMLElement {
    _clickOutside?: (event: Event) => void
    _clickOutsideBinding?: DirectiveBinding
  }
} 