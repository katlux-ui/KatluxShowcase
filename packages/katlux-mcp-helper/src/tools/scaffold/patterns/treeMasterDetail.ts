/** Render a KTree master-detail split layout scaffold. */
export function renderTreeMasterDetail(
	entity: string,
	entityPluralLower: string,
	format: 'pug' | 'html'
): string {
	if (format === 'html') {
		return `<template>
  <KPanel title="${entity} Hierarchy">
    <KGrid direction="row" gap="1.5rem">
      <!-- Master Tree Navigation -->
      <KPanel title="Navigation" class="nav-panel">
        <KTree
          :dataProvider="treeProvider"
          :selectable="true"
          @select="handleSelect"
        />
      </KPanel>

      <!-- Detail View Pane -->
      <KPanel :title="selectedNode ? selectedNode.name : 'Select a node'">
        <div v-if="selectedNode">
          <p><strong>ID:</strong> {{ selectedNode.id }}</p>
          <p><strong>Name:</strong> {{ selectedNode.name }}</p>
        </div>
        <p v-else class="empty-hint">Choose a tree node from the left to view details.</p>
      </KPanel>
    </KGrid>
  </KPanel>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { CTreeClientDataProvider, type ITreeNode } from '@katlux/providers'

interface ${entity}Node extends ITreeNode {
  name: string
  [key: string]: unknown
}

const selectedNode = ref<${entity}Node | null>(null)

const treeProvider = new CTreeClientDataProvider<${entity}Node>({
  idKey: 'id',
  parentIdKey: 'parentId'
})

function handleSelect(node: ITreeNode): void {
  selectedNode.value = node as ${entity}Node
}
</script>

<style lang="scss" scoped>
.nav-panel {
  min-width: 320px;
}

.empty-hint {
  color: var(--primary-600);
}
</style>`
	}

	return `<template lang="pug">
KPanel(title="${entity} Hierarchy")
  KGrid(direction="row" gap="1.5rem")
    //- Master Tree Navigation
    KPanel(title="Navigation" class="nav-panel")
      KTree(
        :dataProvider="treeProvider"
        :selectable="true"
        @select="handleSelect"
      )

    //- Detail View Pane
    KPanel(:title="selectedNode ? selectedNode.name : 'Select a node'")
      div(v-if="selectedNode")
        p #[strong ID:] {{ selectedNode.id }}
        p #[strong Name:] {{ selectedNode.name }}
      p.empty-hint(v-else) Choose a tree node from the left to view details.
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { CTreeClientDataProvider, type ITreeNode } from '@katlux/providers'

interface ${entity}Node extends ITreeNode {
  name: string
  [key: string]: unknown
}

const selectedNode = ref<${entity}Node | null>(null)

const treeProvider = new CTreeClientDataProvider<${entity}Node>({
  idKey: 'id',
  parentIdKey: 'parentId'
})

function handleSelect(node: ITreeNode): void {
  selectedNode.value = node as ${entity}Node
}
</script>

<style lang="scss" scoped>
.nav-panel {
  min-width: 320px;
}

.empty-hint {
  color: var(--primary-600);
}
</style>`
}

