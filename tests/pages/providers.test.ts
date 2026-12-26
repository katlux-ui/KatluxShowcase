import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { allowExpectedWarnings } from '../setup'
import * as Providers from '@katlux/providers'
import ProvidersIndexPage from '~/pages/providers/index.vue'

// Helper to poll until an asynchronous DOM/state predicate is met
async function waitFor(predicate: () => boolean, timeout = 3000, step = 30) {
  const start = Date.now()
  while (!predicate()) {
    if (Date.now() - start > timeout) {
      throw new Error(`Timed out waiting for predicate after ${timeout}ms`)
    }
    await new Promise(resolve => setTimeout(resolve, step))
  }
}

// Functional stubs that emit standard Vue events for interactive integration testing
const functionalStubs = {
  NuxtLink: { template: '<a><slot /></a>' },
  KGrid: { template: '<div class="k-grid-stub"><slot /></div>' },
  KPanel: {
    template: '<div class="k-panel-stub"><div v-if="$slots.header" class="k-panel-header"><slot name="header" /></div><div class="k-panel-body"><slot /></div></div>'
  },
  KTabs: { template: '<div class="k-tabs-stub"><slot /></div>' },
  KTabItem: { template: '<div class="k-tab-item-stub"><slot /></div>' },
  KButton: {
    props: ['disabled', 'type', 'size'],
    emits: ['click'],
    template: '<button class="k-button-stub" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>'
  },
  KTextbox: {
    props: ['modelValue', 'disabled', 'label', 'type', 'placeholder'],
    emits: ['update:modelValue'],
    template: `
      <div class="k-textbox-stub">
        <label v-if="label">{{ label }}</label>
        <input
          class="k-input-stub"
          :type="type || 'text'"
          :value="modelValue"
          :disabled="disabled"
          :placeholder="placeholder"
          @input="$emit('update:modelValue', $event.target.value)"
        />
        <slot />
      </div>
    `
  },
  KCombobox: {
    props: ['modelValue', 'dataProvider', 'labelField', 'valueField', 'label'],
    emits: ['update:modelValue'],
    template: `
      <div class="k-combobox-stub">
        <label v-if="label">{{ label }}</label>
        <select
          class="k-select-stub"
          :value="modelValue"
          @change="$emit('update:modelValue', $event.target.value)"
        >
          <slot />
        </select>
      </div>
    `
  },
  ShowcaseViewer: {
    template: '<div class="showcase-viewer-stub"><div class="showcase-content"><slot name="showcase" /></div><div class="code-content"><slot name="code" /></div></div>'
  },
  CodeBlock: { template: '<div class="code-block-stub"><slot /></div>' },
  KIcon: { template: '<span class="k-icon-stub"></span>' }
}

describe('Providers Index Page (apps/showcase/pages/providers/index.vue)', () => {
  beforeAll(() => {
    Object.assign(globalThis, Providers)
  })

  it('should render providers index page component correctly', () => {
    const wrapper = mount(ProvidersIndexPage, {
      global: { stubs: functionalStubs }
    })

    expect(wrapper.exists()).toBe(true)
    expect(wrapper.find('h1').text()).toContain('Providers')
  })
})

describe('Request Queue Showcase (apps/showcase/pages/providers/request/request-queue.vue)', () => {
  let fetchMock: any

  beforeEach(() => {
    Object.assign(globalThis, Providers)
    fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('fail-test')) {
        return Promise.reject({ status: 500, message: 'Internal Server Error' })
      }
      return Promise.resolve({ success: true })
    })
    vi.stubGlobal('$fetch', fetchMock)
  })

  afterEach(async () => {
    vi.unstubAllGlobals()
  })

  it('interactively handles enqueue, FIFO flush, dead-letter quarantine, retry, and clear', async () => {
    const RequestQueuePage = (await import('~/pages/providers/request/request-queue.vue')).default
    const wrapper = mount(RequestQueuePage, {
      global: { stubs: functionalStubs }
    })
    await flushPromises()

    // Clean initial slate
    const clearInitialBtn = wrapper.findAll('button').find(b => b.text().includes('Clear Queue'))
    if (clearInitialBtn) {
      await clearInitialBtn.trigger('click')
      await flushPromises()
    }

    expect(wrapper.text()).toContain('No pending queue operations')

    // 1. Enqueue mutation
    const enqueueBtn = wrapper.findAll('button').find(b => b.text().includes('Enqueue Mutation'))!
    await enqueueBtn.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Pending Queue (1)')
    expect(wrapper.text()).toContain('/api/v1/invoices/')

    // 2. Flush All (FIFO)
    const flushBtn = wrapper.findAll('button').find(b => b.text().includes('Flush All (FIFO)'))!
    await flushBtn.trigger('click')
    await flushPromises()

    expect(fetchMock).toHaveBeenCalled()
    expect(wrapper.text()).toContain('Pending Queue (0)')
    expect(wrapper.text()).toContain('No pending queue operations')

    // 3. Enqueue 500 Failure
    const failBtn = wrapper.findAll('button').find(b => b.text().includes('Enqueue 500 Failure'))!
    await failBtn.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Pending Queue (1)')
    expect(wrapper.text()).toContain('/api/v1/fail-test')

    // Flush to trigger failure -> move to dead-letter queue
    await flushBtn.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Pending Queue (0)')
    expect(wrapper.text()).toContain('Dead-Letter Queue (1)')
    expect(wrapper.text()).toContain('500')

    // 4. Retry (Front)
    const retryBtn = wrapper.findAll('button').find(b => b.text().includes('Retry (Front)'))!
    await retryBtn.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Dead-Letter Queue (0)')
    expect(wrapper.text()).toContain('Pending Queue (1)')

    // 5. Clear Queue
    const clearBtn = wrapper.findAll('button').find(b => b.text().includes('Clear Queue'))!
    await clearBtn.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Pending Queue (0)')
    expect(wrapper.text()).toContain('Dead-Letter Queue (0)')
  })
})

describe('Request Provider Registry Showcase (apps/showcase/pages/providers/request/request-provider-registry.vue)', () => {
  beforeEach(() => {
    Object.assign(globalThis, Providers)
    Providers.RequestProviderRegistry.clear()
  })

  afterEach(() => {
    Providers.RequestProviderRegistry.clear()
  })

  it('interactively registers demo provider, triggers deduplicated mutation refresh, and clears registry', async () => {
    const RegistryPage = (await import('~/pages/providers/request/request-provider-registry.vue')).default
    const wrapper = mount(RegistryPage, {
      global: { stubs: functionalStubs }
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Active Registry Subscriptions (0)')
    expect(wrapper.text()).toContain('No active provider registrations')

    // 1. Register demo provider
    const registerBtn = wrapper.findAll('button').find(b => b.text().includes('Register Demo Provider'))!
    await registerBtn.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Active Registry Subscriptions (1)')
    expect(wrapper.text()).toContain('Provider 1')
    expect(wrapper.text()).toContain('invoices')
    expect(wrapper.text()).toContain('sales')
    expect(wrapper.text()).toContain('Not refreshed yet')

    // 2. Trigger mutation for 'invoices' tag
    const triggerBtn = wrapper.findAll('button').find(b => b.text().includes('Trigger Mutation'))!
    await triggerBtn.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Refreshed at')
    expect(wrapper.text()).toContain('hard=true')

    // 3. Clear registry
    const clearBtn = wrapper.findAll('button').find(b => b.text().includes('Clear Registry'))!
    await clearBtn.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Active Registry Subscriptions (0)')
    expect(wrapper.text()).toContain('No active provider registrations')
  })
})

describe('Key Pinning Showcase (apps/showcase/pages/providers/encryption/key-pinning.vue)', () => {
  beforeAll(() => {
    Object.assign(globalThis, Providers)
  })

  it('interactively verifies TOFU pinning, fingerprint generation, store persistence, MITM tamper rejection, and pin reset', async () => {
    const KeyPinningPage = (await import('~/pages/providers/encryption/key-pinning.vue')).default
    const wrapper = mount(KeyPinningPage, {
      global: { stubs: functionalStubs }
    })
    await flushPromises()

    expect(wrapper.find('h1').text()).toContain('Key Pinning')
    expect(wrapper.text()).not.toContain('Active Pinned Record')

    const getButtons = () => {
      const allBtns = wrapper.findAll('button')
      return {
        pin: allBtns.find(b => b.text().includes('Pin New Key (TOFU)')),
        verify: allBtns.find(b => b.text().includes('Verify Current Key')),
        mitm: allBtns.find(b => b.text().includes('Simulate MITM Attack')),
        clear: allBtns.find(b => b.text().includes('Clear Pin'))
      }
    }

    let btns = getButtons()
    expect(btns.pin?.attributes('disabled')).toBeUndefined()
    expect(btns.verify?.attributes('disabled')).toBeDefined()
    expect(btns.mitm?.attributes('disabled')).toBeDefined()
    expect(btns.clear?.attributes('disabled')).toBeDefined()

    // 1. TOFU Key Pinning Workflow
    await btns.pin!.trigger('click')
    await waitFor(() => wrapper.text().includes('Active Pinned Record (tenant-service-01)'))

    btns = getButtons()
    expect(btns.pin?.attributes('disabled')).toBeDefined()
    expect(btns.verify?.attributes('disabled')).toBeUndefined()
    expect(btns.mitm?.attributes('disabled')).toBeUndefined()
    expect(btns.clear?.attributes('disabled')).toBeUndefined()

    // Verify Active Pinned Record renders with entityId and SHA-256 fingerprint
    const fingerprintCode = wrapper.find('.pin-code').text()
    expect(fingerprintCode).toMatch(/^SHA256:[A-Za-z0-9_-]+/i)
    expect(wrapper.find('.pin-details').text()).toContain('tenant-service-01')
    expect(wrapper.text()).toContain('TOFU_PIN_COMMITTED')
    expect(wrapper.find('.status-banner').text()).toContain('Trusted key pinned')

    // 2. Key Verification Workflow
    await btns.verify!.trigger('click')
    await waitFor(() => wrapper.text().includes('PIN_VERIFIED'))
    expect(wrapper.find('.status-banner').text()).toContain('Integrity check passed')

    // 3. MITM & Tamper Detection Workflow
    await btns.mitm!.trigger('click')
    await waitFor(() => wrapper.text().includes('MITM_ATTACK_DETECTED'))
    expect(wrapper.find('.status-banner.status-danger').exists()).toBe(true)
    expect(wrapper.find('.status-banner').text()).toContain('SECURITY ALERT: Rogue public key rejected!')

    // Verify audit log has the tamper rejection entry
    expect(wrapper.find('.audit-log-list').text()).toContain('MITM_PREVENTED')

    // 4. Reset Pin Workflow
    await btns.clear!.trigger('click')
    await waitFor(() => !wrapper.text().includes('Active Pinned Record'))

    btns = getButtons()
    expect(btns.pin?.attributes('disabled')).toBeUndefined()
    expect(btns.verify?.attributes('disabled')).toBeDefined()
    expect(btns.mitm?.attributes('disabled')).toBeDefined()
    expect(btns.clear?.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('PIN_CLEARED')
    expect(wrapper.find('.status-banner').text()).toContain('Pin for entity "tenant-service-01" has been deleted')
  })
})

describe('Dataset Migration & Re-encryption Showcase (apps/showcase/pages/providers/encryption/migration.vue)', () => {
  beforeAll(() => {
    Object.assign(globalThis, Providers)
  })

  it('interactively runs dataset re-encryption, tracks batch telemetry, verifies zero data loss, and resets dataset', async () => {
    allowExpectedWarnings()
    const MigrationPage = (await import('~/pages/providers/encryption/migration.vue')).default
    const wrapper = mount(MigrationPage, {
      global: { stubs: functionalStubs }
    })

    // Wait for onMounted initMockDataset to populate 5 mock rows encrypted with k2025
    await waitFor(() => wrapper.findAll('tbody tr').length === 5, 10000)

    // Assert initial state: 5 rows encrypted with legacy k2025
    const initialRows = wrapper.findAll('tbody tr')
    expect(initialRows).toHaveLength(5)
    expect(wrapper.findAll('.kid-pill.legacy')).toHaveLength(5)
    for (const row of initialRows) {
      expect(row.find('.kid-pill').text()).toBe('k2025')
    }
    expect(wrapper.text()).toContain('$145,000')
    expect(wrapper.text()).toContain('$110,000')
    expect(wrapper.text()).toContain('$165,000')
    expect(wrapper.text()).toContain('$98,000')
    expect(wrapper.text()).toContain('$180,000')

    // Trigger Run Dataset Migration
    const runBtn = wrapper.findAll('button').find(b => b.text().includes('Run Dataset Migration'))!
    await runBtn.trigger('click')

    // Await migration completion: scannedRows === 5, migratedRows === 5
    await waitFor(
      () => wrapper.find('.metric-val.success').exists() && wrapper.find('.metric-val.success').text() === '5',
      20000
    )

    // Assert telemetry dashboard metrics
    expect(wrapper.text()).toContain('Scanned:5 / 5')
    expect(wrapper.find('.metric-val.success').text()).toBe('5')

    // Assert all 5 rows have migrated to targetKid 'k2026'
    const migratedRows = wrapper.findAll('tbody tr')
    expect(migratedRows).toHaveLength(5)
    expect(wrapper.findAll('.kid-pill.migrated')).toHaveLength(5)
    for (const row of migratedRows) {
      expect(row.find('.kid-pill').text()).toBe('k2026')
    }

    // Verify plaintext integrity: zero data loss across all rows
    expect(wrapper.text()).toContain('$145,000')
    expect(wrapper.text()).toContain('$110,000')
    expect(wrapper.text()).toContain('$165,000')
    expect(wrapper.text()).toContain('$98,000')
    expect(wrapper.text()).toContain('$180,000')

    // Reset dataset and verify all revert to legacy k2025
    const resetBtn = wrapper.findAll('button').find(b => b.text().includes('Reset Mock Dataset'))!
    await resetBtn.trigger('click')
    await waitFor(() => wrapper.findAll('.kid-pill.legacy').length === 5, 10000)

    for (const row of wrapper.findAll('tbody tr')) {
      expect(row.find('.kid-pill').text()).toBe('k2025')
    }
  }, 30000)
})

describe('Multi-KID Blind Index Search Showcase (apps/showcase/pages/providers/encryption/blind-index-search.vue)', () => {
  beforeAll(() => {
    Object.assign(globalThis, Providers)
  })

  it('interactively performs encrypted search, generates multi-KID tokens, rewrites AST filter, and handles reset', async () => {
    const BlindIndexPage = (await import('~/pages/providers/encryption/blind-index-search.vue')).default
    const wrapper = mount(BlindIndexPage, {
      global: { stubs: functionalStubs }
    })

    const getDatasetRows = () => wrapper.findAll('table[aria-label="Encrypted Dataset Results"] tbody tr')

    // Wait for onMounted initDataset to populate 4 encrypted user records
    await waitFor(() => getDatasetRows().length === 4, 10000)

    // Verify initial state has 4 rows (Alice, Bob, Carol, David) across mixed keys k2025 and k2026
    expect(getDatasetRows()).toHaveLength(4)
    expect(wrapper.text()).toContain('Alice Smith')
    expect(wrapper.text()).toContain('Bob Jones')
    expect(wrapper.text()).toContain('Carol White')
    expect(wrapper.text()).toContain('David Miller')

    const getButtons = () => {
      const allBtns = wrapper.findAll('button')
      return {
        search: allBtns.find(b => b.text().includes('Execute Blind Index Search')),
        reset: allBtns.find(b => b.text().includes('Reset Search'))
      }
    }

    // 1. Search for Alice ('alice@securesuite.io')
    const input = wrapper.find('.k-input-stub')
    await input.setValue('alice@securesuite.io')
    await getButtons().search!.trigger('click')

    // Wait for tokens list and rewritten AST to appear
    await waitFor(() => wrapper.findAll('.token-item').length > 0 && wrapper.text().includes('Rewritten Filter AST'), 10000)

    // Assert candidate tokens generated for both k2025 (search-only) and k2026 (active)
    const tokenItems = wrapper.findAll('.token-item')
    expect(tokenItems).toHaveLength(2)
    expect(wrapper.text()).toContain('k2025 (search-only)')
    expect(wrapper.text()).toContain('k2026 (active)')

    // Assert rewritten AST exists and targets email_bidx
    expect(wrapper.text()).toContain('Rewritten Filter AST')
    expect(wrapper.text()).toContain('email_bidx')

    // Assert strictly Alice is matched (1 row) over ciphertext
    const matchingRows = getDatasetRows()
    expect(matchingRows).toHaveLength(1)
    expect(matchingRows[0].text()).toContain('Alice Smith')
    expect(wrapper.text()).not.toContain('Bob Jones')

    // 2. Search for non-existent email
    await input.setValue('unknown@corp.com')
    await getButtons().search!.trigger('click')
    await waitFor(() => getDatasetRows().length === 0)

    expect(getDatasetRows()).toHaveLength(0)
    expect(wrapper.text()).toContain('Encrypted Dataset Results (0 matches)')

    // 3. Reset Search
    await getButtons().reset!.trigger('click')
    await waitFor(() => getDatasetRows().length === 4, 10000)

    expect(getDatasetRows()).toHaveLength(4)
    expect(wrapper.findAll('.token-item')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('Rewritten Filter AST')
  })

  it('classifies national IDs, SSNs, tax IDs, and phone numbers under AES-256-GCM rather than blind indexing', async () => {
    const BlindIndexPage = (await import('~/pages/providers/encryption/blind-index-search.vue')).default
    const wrapper = mount(BlindIndexPage, {
      global: { stubs: functionalStubs }
    })
    await flushPromises()

    const cards = wrapper.findAll('.matrix-card')
    const envelopeCard = cards.find(c => c.text().includes('Standard AES-256-GCM Envelope Encryption'))
    const blindIndexCard = cards.find(c => c.text().includes('Blind Index Equality Token'))

    expect(envelopeCard).toBeDefined()
    expect(blindIndexCard).toBeDefined()

    const envelopeText = envelopeCard!.text()
    expect(envelopeText).toContain('ssn')
    expect(envelopeText).toContain('tax_id')
    expect(envelopeText).toContain('national_id')
    expect(envelopeText).toContain('phone_number')
    expect(envelopeText).toContain('offline enumeration')

    const blindIndexText = blindIndexCard!.text()
    const suitableLine = blindIndexText.split('Queries:')[0]
    expect(suitableLine).not.toContain('ssn')
    expect(suitableLine).not.toContain('tax_id')
    expect(suitableLine).not.toContain('national_id')
    expect(suitableLine).not.toContain('phone_number')
    expect(suitableLine).toContain('email')
    expect(suitableLine).toContain('uuid')
    expect(blindIndexText).toContain('offline enumeration')

    // Public showcase copy must not leak internal ticket or design doc IDs
    expect(wrapper.text()).not.toMatch(/\b(?:RFC|TASK|DEBT|BUG)-\d+\b/)
  })
})

describe('Encryption Showcase Guidance Hygiene', () => {
  beforeAll(() => {
    Object.assign(globalThis, Providers)
  })

  it('keeps EncryptionSuitabilityTab and EncryptionLocalProvidersTab free of blind-index recommendations for SSNs, national IDs, and phone numbers', async () => {
    const EncryptionSuitabilityTab = (await import('~/components/examples/providers/EncryptionSuitabilityTab.vue')).default
    const suitabilityWrapper = mount(EncryptionSuitabilityTab, {
      global: { stubs: functionalStubs }
    })

    const rows = suitabilityWrapper.findAll('tbody tr')
    const envelopeRow = rows.find(r => r.text().includes('Standard AES-256-GCM Envelope Encryption'))
    const blindIndexRow = rows.find(r => r.text().includes('Blind Index Equality Token'))

    expect(envelopeRow).toBeDefined()
    expect(blindIndexRow).toBeDefined()
    expect(envelopeRow!.text()).toContain('national_id')
    expect(envelopeRow!.text()).toContain('phone_number')
    expect(envelopeRow!.text()).toContain('offline enumeration')

    const suitableCell = blindIndexRow!.findAll('td')[1].text()
    expect(suitableCell).not.toContain('ssn')
    expect(suitableCell).not.toContain('tax_id')
    expect(suitableCell).not.toContain('national_id')
    expect(suitableCell).not.toContain('phone_number')
    expect(blindIndexRow!.text()).toContain('offline enumeration')
    expect(suitabilityWrapper.text()).not.toMatch(/\b(?:RFC|TASK|DEBT|BUG)-\d+\b/)

    const EncryptionLocalProvidersTab = (await import('~/components/examples/providers/EncryptionLocalProvidersTab.vue')).default
    const localWrapper = mount(EncryptionLocalProvidersTab, {
      global: { stubs: functionalStubs }
    })
    const localText = localWrapper.text()
    expect(localText).not.toMatch(/apply blind indexing to[^.]*(SSNs|tax IDs|national IDs|phone numbers)/i)
    expect(localText).toContain('offline enumeration')
    expect(localText).not.toMatch(/\b(?:RFC|TASK|DEBT|BUG)-\d+\b/)
  })

  it('keeps encryption MCP manifest controlledLeakage guidance aligned against blind-indexing SSNs and phone numbers', () => {
    const manifestPath = resolve(__dirname, '../../packages/katlux-mcp-helper/src/data/encryption.manifest.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const togglePoint: string = manifest.instructions.controlledLeakage.points.find((p: string) =>
      p.includes('Toggle 1 (blindIndex)')
    )
    expect(togglePoint).toBeDefined()
    expect(togglePoint).not.toMatch(/Safe only for[^.]*(SSN|phone|national)/i)
    expect(togglePoint).toContain('offline enumeration')
    expect(manifest.integrations.searchIndex.example).not.toContain("'phone'")
  })
})
