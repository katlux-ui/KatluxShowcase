import type { ScaffoldDensity } from '../../../types.js'

/** Render an empty-page SFC scaffold for the requested entity. */
export function renderEmptyPage(
	entity: string,
	entityPlural: string,
	format: 'pug' | 'html',
	density: ScaffoldDensity = 'minimal'
): string {
	if (density === 'minimal') {
		if (format === 'html') {
			return `<template>
  <KPanel title="${entityPlural}">
    <div class="empty-state-wrapper">
      <p class="empty-text">No ${entityPlural.toLowerCase()} recorded yet.</p>
    </div>
  </KPanel>
</template>

<style lang="scss" scoped>
.empty-state-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 1.5rem;
}

.empty-text {
  color: var(--primary-600);
  margin: 0;
}
</style>`
		}

		return `<template lang="pug">
KPanel(title="${entityPlural}")
  .empty-state-wrapper
    p.empty-text No ${entityPlural.toLowerCase()} recorded yet.
</template>

<style lang="scss" scoped>
.empty-state-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 1.5rem;
}

.empty-text {
  color: var(--primary-600);
  margin: 0;
}
</style>`
	}

	if (format === 'html') {
		return `<template>
  <KPanel title="${entityPlural}">
    <template #header>
      <KGrid direction="row" justify="space-between" align="center">
        <h2 class="title">${entityPlural}</h2>
        <KButton type="primary" icon="plus" @click="handleCreate">Add ${entity}</KButton>
      </KGrid>
    </template>

    <div class="empty-state-wrapper">
      <p class="empty-text">No ${entityPlural.toLowerCase()} recorded yet.</p>
      <KButton type="primary" icon="plus" @click="handleCreate">Create your first ${entity}</KButton>
    </div>
  </KPanel>
</template>

<script setup lang="ts">
function handleCreate(): void {
  // Navigation or modal trigger
}
</script>

<style lang="scss" scoped>
.title {
  color: var(--primary-900);
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0;
}

.empty-state-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 1.5rem;
  gap: 1rem;
}

.empty-text {
  color: var(--primary-600);
  margin: 0;
}
</style>`
	}

	return `<template lang="pug">
KPanel(title="${entityPlural}")
  template(#header)
    KGrid(direction="row" justify="space-between" align="center")
      h2.title ${entityPlural}
      KButton(type="primary" icon="plus" @click="handleCreate") Add ${entity}

  .empty-state-wrapper
    p.empty-text No ${entityPlural.toLowerCase()} recorded yet.
    KButton(type="primary" icon="plus" @click="handleCreate") Create your first ${entity}
</template>

<script setup lang="ts">
function handleCreate(): void {
  // Navigation or modal trigger
}
</script>

<style lang="scss" scoped>
.title {
  color: var(--primary-900);
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0;
}

.empty-state-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem 1.5rem;
  gap: 1rem;
}

.empty-text {
  color: var(--primary-600);
  margin: 0;
}
</style>`
}

/** Render a multi-chart analytics dashboard scaffold. */
export function renderChartDashboard(
	entity: string,
	entityPluralLower: string,
	format: 'pug' | 'html'
): string {
	if (format === 'html') {
		return `<template>
  <KPanel title="${entity} Analytics">
    <KGrid direction="row" columns="repeat(auto-fit, minmax(360px, 1fr))" gap="1.5rem">
      <KPanel title="Trends Over Time">
        <KLineChart
          :dataProvider="chartProvider"
          xField="date"
          yField="value"
          color="var(--primary-500)"
        />
      </KPanel>

      <KPanel title="Distribution by Segment">
        <KBarChart
          :dataProvider="chartProvider"
          xField="segment"
          yField="count"
        />
      </KPanel>
    </KGrid>
  </KPanel>
</template>

<script setup lang="ts">
const chartProvider = new CAPIFlatServerDataProvider({
  url: '/api/charts/${entityPluralLower}',
  pageSize: -1
})
</script>`
	}

	return `<template lang="pug">
KPanel(title="${entity} Analytics")
  KGrid(direction="row" columns="repeat(auto-fit, minmax(360px, 1fr))" gap="1.5rem")
    KPanel(title="Trends Over Time")
      KLineChart(
        :dataProvider="chartProvider"
        xField="date"
        yField="value"
        color="var(--primary-500)"
      )

    KPanel(title="Distribution by Segment")
      KBarChart(
        :dataProvider="chartProvider"
        xField="segment"
        yField="count"
      )
</template>

<script setup lang="ts">
const chartProvider = new CAPIFlatServerDataProvider({
  url: '/api/charts/${entityPluralLower}',
  pageSize: -1
})
</script>`
}

