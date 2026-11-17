<template>
  <div class="products-catalog-page">
    <header class="catalog-header">
      <div class="breadcrumbs">
        <span>Warehouse & Inventory</span> / <span>Catalog Explorer</span>
      </div>
      <h2>Hierarchical Product Catalog & Stock Matrix</h2>
      <p>Browse category structures, child SKU assignments, and warehouse inventory levels.</p>
    </header>

    <div class="catalog-toolbar">
      <div class="search-box">
        <input
          v-model="catalogSearch"
          placeholder="Search by SKU, product title, or barcode..."
          class="catalog-search-input"
        />
      </div>
      <div class="actions">
        <KButton type="secondary" @click="handleExportCatalog">Export Tree</KButton>
        <KButton type="primary" @click="handleAddProduct">+ New Product</KButton>
      </div>
    </div>

    <KGrid :columns="12" class="catalog-grid">
      <KPanel title="Category Tree Navigation" class="col-span-4 tree-sidebar">
        <ProductTree
          :provider="productsTreeProvider"
          @selectNode="handleCategorySelect"
        />
      </KPanel>

      <KPanel title="Product Variants & Inventory" class="col-span-8 detail-pane">
        <div v-if="selectedCategory" class="category-details">
          <h3>{{ selectedCategory.name }}</h3>
          <p class="category-meta">SKU: {{ selectedCategory.sku }} | Category: {{ selectedCategory.category }}</p>
          <div class="pricing-card">
            <span class="label">Unit Price:</span>
            <span class="price-val">${{ selectedCategory.price }}</span>
          </div>
        </div>
        <div v-else class="details-placeholder">
          <p>Select any category or product node from the left tree navigation to inspect variants.</p>
        </div>
      </KPanel>
    </KGrid>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { productsTreeProvider } from '~/composables/useProducts'
import type { IProductItem } from '~/types/product'

const catalogSearch = ref('')
const selectedCategory = ref<IProductItem | null>(null)

function handleCategorySelect(node: IProductItem) {
  selectedCategory.value = node
}

function handleExportCatalog() {
  console.log('Exporting catalog hierarchy...')
}

function handleAddProduct() {
  console.log('Open add product drawer...')
}
</script>

<style scoped>
.products-catalog-page {
  padding: 1.5rem;
}
.catalog-header {
  margin-bottom: 1.25rem;
  border-bottom: 1px solid #e5e7eb;
  padding-bottom: 1rem;
}
.catalog-toolbar {
  display: flex;
  justify-content: space-between;
  margin-bottom: 1.25rem;
}
.catalog-search-input {
  width: 320px;
  padding: 0.5rem 0.75rem;
  border-radius: 6px;
  border: 1px solid #d1d5db;
}
.catalog-grid {
  gap: 1.5rem;
}
.pricing-card {
  margin-top: 1rem;
  padding: 0.75rem;
  background: #f9fafb;
  border-radius: 6px;
}
</style>
