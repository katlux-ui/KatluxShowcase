<template>
  <div class="product-tree-component">
    <div class="tree-search">
      <input
        v-model="searchQuery"
        placeholder="Filter product categories..."
        class="tree-search-input"
      />
    </div>
    <div class="tree-wrapper">
      <KTree
        :dataProvider="props.provider"
        labelKey="name"
        childrenKey="children"
        :expandAll="false"
        @nodeClick="handleNodeSelect"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{
  provider: any
}>()

const emit = defineEmits<{
  (e: 'selectNode', node: any): void
}>()

const searchQuery = ref('')

function handleNodeSelect(node: any) {
  emit('selectNode', node)
}
</script>

<style scoped>
.product-tree-component {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.tree-search-input {
  width: 100%;
  padding: 0.5rem;
  border-radius: 6px;
  border: 1px solid #d1d5db;
}
.tree-wrapper {
  max-height: 500px;
  overflow-y: auto;
}
</style>
