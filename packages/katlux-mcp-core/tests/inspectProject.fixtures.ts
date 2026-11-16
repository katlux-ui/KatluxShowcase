import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { clearWorkspaceIndexCache } from '../src/index.js'

/**
 * Local test fixture builder for inspectProject specs.
 */
export function createInspectOrdersFixture(): string {
	const fixtureDir = mkdtempSync(join(tmpdir(), 'katlux-inspect-fixture-'))

	// 1. package.json
	writeFileSync(
		join(fixtureDir, 'package.json'),
		JSON.stringify({
			name: 'fixture-app',
			dependencies: {
				vue: '^3.5.0',
				nuxt: '^3.15.0',
				'@katlux/toolkit': '^0.1.0-alpha.24',
				'@katlux/providers': '^0.1.0-alpha.24'
			}
		})
	)
	writeFileSync(join(fixtureDir, 'nuxt.config.ts'), 'export default {}')

	// 2. Server routes
	mkdirSync(join(fixtureDir, 'server/api/orders'), { recursive: true })
	mkdirSync(join(fixtureDir, 'server/api/users'), { recursive: true })
	mkdirSync(join(fixtureDir, 'server/routes/catchall'), { recursive: true })

	writeFileSync(
		join(fixtureDir, 'server/api/orders/list.post.ts'),
		'export default defineEventHandler(() => ({ orders: [] }))'
	)
	writeFileSync(
		join(fixtureDir, 'server/api/users/[id].get.ts'),
		'export default defineEventHandler((event) => ({ id: event.context.params?.id }))'
	)
	writeFileSync(
		join(fixtureDir, 'server/routes/catchall/[...slug].ts'),
		'export default defineEventHandler(() => ({ catchall: true }))'
	)

	// 3. Composables & Providers
	mkdirSync(join(fixtureDir, 'composables'), { recursive: true })
	writeFileSync(
		join(fixtureDir, 'composables/useOrders.ts'),
		`import { CAPIFlatServerDataProvider } from '@katlux/providers'

export const ordersProvider = new CAPIFlatServerDataProvider({
  pageSize: 25,
  idKey: 'orderId',
  encryption: { key: 'MY_VERY_SECRET_KEY_NEVER_REVEAL' }
})
ordersProvider.setAPIUrl('/api/orders/list')
`
	)

	writeFileSync(
		join(fixtureDir, 'composables/useDynamic.ts'),
		`import { CAPIFlatServerDataProvider } from '@katlux/providers'

export const dynProvider = new CAPIFlatServerDataProvider({ pageSize: 10 })
const entity = 'orders'
dynProvider.setAPIUrl(\`/api/\${entity}\`)
`
	)

	// 4. Custom Component
	mkdirSync(join(fixtureDir, 'components'), { recursive: true })
	writeFileSync(
		join(fixtureDir, 'components/UserCard.vue'),
		`<template lang="pug">
.user-card
  p User Info
</template>
`
	)

	// 5. Pages with Pug & HTML, unknown prop typo, deprecated components, styles & tokens
	mkdirSync(join(fixtureDir, 'pages'), { recursive: true })
	writeFileSync(
		join(fixtureDir, 'pages/orders.vue'),
		`<template lang="pug">
.orders-page
  k-datatable(:dataProvider="ordersProvider" pagesize="25" :legacySort="true")
    template(#cell-status)
      span Status Cell
  LazyKButton(type="primary" @click="handleClick") Submit
  KModal(v-model="isOpen")
    UserCard
</template>

<script setup lang="ts">
import { ordersProvider } from '~/composables/useOrders'
const isOpen = ref(false)
</script>

<style scoped lang="scss">
.orders-page {
  --k-button-bg: var(--primary-500);
}
.order-card {
  color: red;
}
</style>
`
	)

	writeFileSync(
		join(fixtureDir, 'pages/htmlView.vue'),
		`<template>
  <div class="html-page">
    <KDatatable :dataProvider="htmlOrdersProvider" />
    <KOldTable />
  </div>
</template>

<script setup lang="ts">
import { CAPIFlatServerDataProvider } from '@katlux/providers'
const htmlOrdersProvider = new CAPIFlatServerDataProvider({ pageSize: 50 })
htmlOrdersProvider.setAPIUrl('/api/users/123')
</script>
`
	)

	// 6. Linked TODO task
	mkdirSync(join(fixtureDir, 'todo/tasks'), { recursive: true })
	writeFileSync(
		join(fixtureDir, 'todo/tasks/TASK-099-orders-refactor.md'),
		`# TASK-099 Orders Refactor
Refactors pages/orders.vue and composables/useOrders.ts
`
	)

	return fixtureDir
}

export function cleanupInspectFixture(fixtureDir: string): void {
	clearWorkspaceIndexCache()
	if (existsSync(fixtureDir)) {
		rmSync(fixtureDir, { recursive: true, force: true })
	}
}

