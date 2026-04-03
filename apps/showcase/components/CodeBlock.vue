<template lang="pug">
.code-block
  .code-header
    span.lang-badge {{ displayLang }}
    button.copy-btn(@click="copyCode" :class="{ copied: isCopied }")
      span {{ isCopied ? '✓ Copied' : 'Copy' }}
  pre
    code(:class="`language-${lang}`" v-html="highlighted")
  div(ref="slotRef" style="display:none")
    slot
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUpdated } from 'vue'
import hljs from 'highlight.js/lib/core'
import typescript from 'highlight.js/lib/languages/typescript'
import javascript from 'highlight.js/lib/languages/javascript'
import xml from 'highlight.js/lib/languages/xml'
import bash from 'highlight.js/lib/languages/bash'

hljs.registerLanguage('typescript', typescript)
hljs.registerLanguage('javascript', javascript)
hljs.registerLanguage('html', xml)
hljs.registerLanguage('xml', xml)
hljs.registerLanguage('bash', bash)
hljs.registerLanguage('pug', javascript) // fallback

const props = withDefaults(defineProps<{
  lang?: string
}>(), {
  lang: 'typescript',
})

const slotRef = ref<HTMLDivElement | null>(null)
const isCopied = ref(false)
const rawCode = ref('')

/** Strip common leading whitespace from all non-empty lines */
function dedent(code: string): string {
  if (!code) return ''
  const lines = code.split('\n')
  // Remove leading/trailing blank lines
  while (lines.length && !lines[0].trim()) lines.shift()
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
  if (lines.length === 0) return ''
  
  // Find minimum indentation of non-empty lines
  const indents = lines
    .filter(l => l.trim())
    .map(l => l.match(/^(\s*)/)?.[1].length ?? 0)
  const minIndent = indents.length > 0 ? Math.min(...indents) : 0
  
  return lines.map(l => l.slice(minIndent)).join('\n')
}

const syncCode = () => {
  if (slotRef.value) {
    // If the slot contains a pre or textarea (from the parent), use its text content
    const target = slotRef.value.querySelector('pre, textarea') || slotRef.value
    rawCode.value = dedent(target.textContent || '')
  }
}

onMounted(syncCode)
onUpdated(syncCode)

const displayLang = computed(() => {
  const map: Record<string, string> = {
    typescript: 'TypeScript',
    javascript: 'JavaScript',
    html: 'HTML',
    xml: 'XML',
    bash: 'Bash',
    pug: 'Pug',
  }
  return map[props.lang] ?? props.lang.toUpperCase()
})

const highlighted = computed(() => {
  const code = rawCode.value
  if (!code) return ''
  try {
    return hljs.highlight(code, { language: props.lang }).value
  } catch {
    return hljs.highlightAuto(code).value
  }
})

async function copyCode() {
  await navigator.clipboard.writeText(rawCode.value)
  isCopied.value = true
  setTimeout(() => (isCopied.value = false), 2000)
}
</script>

<style lang="scss">
// highlight.js atom-one-dark theme (inlined)
.code-block {
  .hljs {
    color: #abb2bf;
    background: transparent;
  }
  .hljs-comment, .hljs-quote { color: #5c6370; font-style: italic; }
  .hljs-doctag, .hljs-keyword, .hljs-formula { color: #c678dd; }
  .hljs-section, .hljs-name, .hljs-selector-tag, .hljs-deletion, .hljs-subst { color: #e06c75; }
  .hljs-literal { color: #56b6c2; }
  .hljs-string, .hljs-regexp, .hljs-addition, .hljs-attribute, .hljs-meta-string { color: #98c379; }
  .hljs-built_in, .hljs-class .hljs-title { color: #e6c07b; }
  .hljs-attr, .hljs-variable, .hljs-template-variable, .hljs-type, .hljs-selector-class,
  .hljs-selector-attr, .hljs-selector-pseudo, .hljs-number { color: #d19a66; }
  .hljs-symbol, .hljs-bullet, .hljs-link, .hljs-meta, .hljs-selector-id, .hljs-title { color: #61aeee; }
  .hljs-emphasis { font-style: italic; }
  .hljs-strong { font-weight: bold; }
  .hljs-link { text-decoration: underline; }
}
</style>

<style lang="scss" scoped>
.code-block {
  background-color: #282c34;
  border-radius: 8px;
  overflow: hidden;
  font-size: 0.875rem;

  .code-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.5rem 1rem;
    background-color: #21252b;
    border-bottom: 1px solid #181a1f;

    .lang-badge {
      font-size: 0.75rem;
      font-weight: 600;
      color: #61aeee;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .copy-btn {
      background: transparent;
      border: 1px solid #4b5263;
      border-radius: 4px;
      color: #abb2bf;
      cursor: pointer;
      font-size: 0.75rem;
      padding: 0.2rem 0.6rem;
      transition: all 0.2s ease;

      &:hover {
        border-color: #61aeee;
        color: #61aeee;
      }

      &.copied {
        border-color: #98c379;
        color: #98c379;
      }
    }
  }

  pre {
    margin: 0;
    padding: 1.25rem 1.5rem;
    overflow-x: auto;

    code {
      font-family: 'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace;
      font-size: 0.875rem;
      line-height: 1.6;
      tab-size: 2;
      white-space: pre;
    }
  }
}
</style>
