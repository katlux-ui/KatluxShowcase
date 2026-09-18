import type { ObjectDirective, DirectiveBinding } from 'vue'

interface ClickOutsideBinding extends DirectiveBinding {
  value: (event: Event) => void
}

interface ClickOutsideOptions {
  handler: (event: Event) => void;
  extraInside?: string | HTMLElement | ((target: HTMLElement) => boolean);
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

      // Default: check if click is inside the element
      if (el === target || el.contains(target)) return;

      // Support for extra 'inside' area(s)
      let handler: (event: Event) => void;
      let extraInside: string | HTMLElement | ((target: HTMLElement) => boolean) | undefined;
      const value = currentBinding.value;
      if (typeof value === 'function') {
        handler = value;
      } else if (value && typeof value === 'object' && typeof value.handler === 'function') {
        handler = value.handler;
        extraInside = value.extraInside;
      } else {
        return;
      }

      let isInsideExtra = false;
      if (extraInside) {
        if (typeof extraInside === 'string') {
          const extraEl = document.querySelector(extraInside);
          if (extraEl && (extraEl === target || extraEl.contains(target))) isInsideExtra = true;
        } else if (extraInside instanceof HTMLElement) {
          if (extraInside === target || extraInside.contains(target)) isInsideExtra = true;
        } else if (typeof extraInside === 'function') {
          if (extraInside(target)) isInsideExtra = true;
        }
      }
      if (isInsideExtra) return;

      // If we get here, the click was truly outside
      handler(event);
    };
    document.addEventListener('click', el._clickOutside, true);
  },

  updated(el: HTMLElement, binding: DirectiveBinding) {
    el._clickOutsideBinding = binding
  },

  unmounted(el: HTMLElement) {
    // Remove event listener when component is unmounted
    if (el._clickOutside) {
      document.removeEventListener('click', el._clickOutside, true)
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