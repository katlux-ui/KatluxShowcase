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
hljs.registerLanguage('vue', xml) // Vue SFCs highlight well as XML

const props = withDefaults(defineProps<{
  lang?: string
}>(), {
  lang: 'typescript',
})

const slotRef = ref<HTMLDivElement | null>(null)
const isCopied = ref(false)
const rawCode = ref('')

const DOCS_MAP: Record<string, string> = {
  // Components
  KDatatable: '/components/datatable',
  KCalendar: '/components/calendar',
  KDataIterator: '/components/dataIterator',
  KGrid: '/components/grid',
  KPanel: '/components/panel',
  KTextbox: '/components/textbox',
  KCombobox: '/components/combobox',
  KButton: '/components/button',
  KIcon: '/components/icon',
  KTabs: '/components/tabs',
  KTabItem: '/components/tabs',
  KLoader: '/components/loader',
  KAccordion: '/components/accordion',
  KAlert: '/components/alert',
  KCheckbox: '/components/checkbox',
  KRadiobox: '/components/radiobox',
  KDropdown: '/components/dropdown',
  KModal: '/components/modal',
  KSlider: '/components/slider',
  KRangeSlider: '/components/rangeslider',
  KTooltip: '/components/tooltip',
  KHourSelect: '/components/hourselect',
  KHourPicker: '/components/hourpicker',
  KDatePicker: '/components/datepicker',
  KDateTimePicker: '/components/datetimepicker',
  KTree: '/components/tree',
  KTreeView: '/components/treeview',
  KTreePicker: '/components/treepicker',
  KMaskTextbox: '/components/masktextbox',
  KGantt: '/components/gantt',

  // Providers & Classes
  CAPIFlatClientDataProvider: '/providers/data/flat-api-client-side',
  CAPIFlatServerDataProvider: '/providers/data/flat-api-server-side',
  CFlatClientDataProvider: '/providers/data/flat-client-side',
  ADataProvider: '/providers/classes/ADataProvider',
  ACacheProvider: '/providers/classes/ACacheProvider',
  CacheProviderFactory: '/providers/cache/custom',
  RequestProvider: '/providers/request/request-provider',
  useDataProvider: '/providers/composables/useDataProvider',
  useVirtualDataset: '/providers/composables/useVirtualDataset',

  // Encryption & Request Classes & Interfaces
  CWebCryptoEncryptionProvider: '/providers/classes/CWebCryptoEncryptionProvider',
  CWebCryptoAESCBCProvider: '/providers/classes/CWebCryptoAESCBCProvider',
  CRSAEncryptionProvider: '/providers/classes/CRSAEncryptionProvider',
  CECDHEncryptionProvider: '/providers/classes/CECDHEncryptionProvider',
  CNodeCryptoEncryptionProvider: '/providers/classes/CNodeCryptoEncryptionProvider',
  CKeyManager: '/providers/classes/CKeyManager',
  AEncryptionProvider: '/providers/classes/AEncryptionProvider',
  IProviderEncryptionOptions: '/providers/interfaces/IProviderEncryptionOptions',
  IEncryptionProvider: '/providers/interfaces/IEncryptionProvider',
  IKeyPair: '/providers/interfaces/IKeyPair',
  IKDFOptions: '/providers/interfaces/IKDFOptions',
  IRequestOptions: '/providers/interfaces/IRequestOptions',
  IEncryptedPayload: '/providers/interfaces/IEncryptionProvider',
  IEncryptionContext: '/providers/interfaces/IEncryptionProvider',


  // Interfaces & Types
  IDataFilter: '/providers/interfaces/IDataFilter',
  IDataSort: '/providers/interfaces/IDataSort',
  TDataRow: '/providers/types/TDataRow',
  ECacheStrategy: '/providers/types/ECacheStrategy',
  EDataFilterOperator: '/providers/types/EDataFilterOperator',
  IBatchProgress: '/providers/types/IBatchProgress',
  IBatchLoadedEvent: '/providers/types/IBatchLoadedEvent',
  CAPITreeClientDataProvider: '/providers/data/tree-api-client-side',
  CTreeClientDataProvider: '/providers/data/tree-client-side',
  IMarkedDay: '/components/interfaces/IMarkedDay',
  IDefinedDay: '/components/interfaces/IDefinedDay',
  IKDatatableAction: '/components/interfaces/IKDatatableAction',
}

const highlighted = computed(() => {
  if (!rawCode.value) return ''
  
  try {
    // Check if the language is registered, otherwise fallback to plain text or a sensible default
    const lang = hljs.getLanguage(props.lang) ? props.lang : 'typescript'
    const res = hljs.highlight(rawCode.value, { language: lang })
    let html = res.value

    // Post-process to add interactive links
    // We look for words that match our DOCS_MAP keys
    // We use a regex that avoids matching inside existing tags or partial words
    Object.entries(DOCS_MAP).forEach(([key, url]) => {
      // Regex matches the word 'key' if it's not preceded or followed by alphanumeric chars
      // and is NOT inside an opening tag (to avoid breaking <span class="...">)
      const regex = new RegExp(`(?<![\\w-])${key}(?![\\w-])(?![^<]*>)`, 'g')
      html = html.replace(regex, `<a href="${url}" target="_blank" rel="noopener noreferrer" class="docs-link">${key}</a>`)
    })

    return html
  } catch (e) {
    console.error('Highlight.js error:', e)
    return rawCode.value // Fallback to raw code
  }
})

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
    vue: 'Vue',
  }
  return map[props.lang] ?? props.lang.toUpperCase()
})

async function copyCode() {
  await navigator.clipboard.writeText(rawCode.value)
  isCopied.value = true
  setTimeout(() => (isCopied.value = false), 2000)
}
</script>

<style lang="scss">
@import "highlight.js/styles/atom-one-dark.css";

.code-block {
  pre code {
    .docs-link {
      color: inherit;
      text-decoration: underline;
      text-decoration-color: #61afef;
      text-underline-offset: 3px;
      transition: all 0.2s;

      &:hover {
        color: #61afef !important;
        text-decoration-color: #e06c75;
      }
    }
  }
}
</style>

<style lang="scss" scoped>
.code-block {
  background-color: #282c34;
  border-radius: var(--gap-md);
  overflow: hidden;
  font-size: 0.875rem;
  border: 1px solid var(--border-color-light);
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  min-width: 0;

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
    width: 100%;
    box-sizing: border-box;
    background-color: #282c34;
    border-bottom-left-radius: var(--gap-md);
    border-bottom-right-radius: var(--gap-md);

    code {
      font-family: 'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace;
      font-size: 0.875rem;
      line-height: 1.6;
      tab-size: 2;
      white-space: pre;
      color: #abb2bf;
      background: transparent !important;

      :deep(.hljs-comment) {
        color: #9ca3af;
      }
    }
  }
}
</style>
