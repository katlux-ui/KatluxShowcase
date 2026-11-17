<template lang="pug">
.orders-management-page
  header.orders-header
    .title-block
      h1 {{ $t ? $t('orders.title') : 'Orders Management' }}
      p.subtitle Manage, track, and audit customer commercial orders across all sales channels.
    .actions-bar
      LazyKButton(type="secondary" @click="handleExportCsv") Export CSV
      LazyKButton(type="primary" @click="openCreateModal") + Create Order

  .filters-card
    .search-row
      .filter-group
        label Status Filter
        .filter-pills
          button.pill(
            v-for="st in statusOptions"
            :key="st.value"
            :class="{ active: currentStatus === st.value }"
            @click="setStatusFilter(st.value)"
          ) {{ st.label }}
      .filter-group
        label Channel
        span.badge All Sales Channels

  .table-container
    k-datatable(
      :dataProvider="ordersProvider"
      :pageSize="25"
      idKey="orderId"
      :selectable="true"
      @rowClick="handleOrderClick"
    )
      template(#cell-orderId="{ row }")
        span.order-id-link # {{ row.orderId }}
      template(#cell-customerName="{ row }")
        .customer-meta
          span.name {{ row.customerName }}
          span.email {{ row.customerEmail }}
      template(#cell-taxId="{ row }")
        span.tax-id-tag(v-if="row.taxId") {{ row.taxId }}
        span.empty-hint(v-else) N/A
      template(#cell-amount="{ row }")
        span.amount-cell {{ formatCurrency(row.amount, row.currency) }}
      template(#cell-status="{ row }")
        span.status-badge(:class="'status-' + row.status") {{ row.status }}
      template(#cell-actions="{ row }")
        button.action-btn(@click.stop="handleViewDetails(row)") View Details

  KModal(v-model="isCreateModalOpen" title="Create New Customer Order")
    .order-form
      p Enter preliminary order details to initialize an invoice.
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { ordersProvider } from '~/composables/useOrders'
import { EOrderStatus } from '~/types/order'

const isCreateModalOpen = ref(false)
const currentStatus = ref<string>('all')

const statusOptions = [
  { label: 'All Orders', value: 'all' },
  { label: 'Pending', value: EOrderStatus.PENDING },
  { label: 'Paid', value: EOrderStatus.PAID },
  { label: 'Shipped', value: EOrderStatus.SHIPPED },
  { label: 'Refunded', value: EOrderStatus.REFUNDED }
]

function setStatusFilter(status: string) {
  currentStatus.value = status
  if (status === 'all') {
    ordersProvider.setFilter(null)
  } else {
    ordersProvider.setFilter({
      field: 'status',
      operator: 'eq',
      value: status
    })
  }
}

function openCreateModal() {
  isCreateModalOpen.value = true
}

function handleExportCsv() {
  console.log('Exporting CSV for orders...')
}

function handleOrderClick(row: any) {
  console.log('Selected order:', row.orderId)
}

function handleViewDetails(row: any) {
  console.log('View details for order:', row.orderId)
}

function formatCurrency(amount: number, currency: string = 'USD'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount || 0)
}
</script>

<style scoped lang="scss">
.orders-management-page {
  --k-button-bg: var(--primary-500);
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;

  .orders-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px solid var(--border-color, #e5e7eb);
    padding-bottom: 1rem;
  }

  .filters-card {
    background: var(--surface-card, #ffffff);
    padding: 1rem 1.25rem;
    border-radius: var(--border-radius-md, 8px);
    border: 1px solid var(--border-color, #e5e7eb);
  }

  .filter-pills {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.5rem;

    .pill {
      padding: 0.25rem 0.75rem;
      border-radius: 9999px;
      border: 1px solid var(--border-color, #d1d5db);
      background: transparent;
      cursor: pointer;

      &.active {
        background: var(--primary-500, #3b82f6);
        color: #ffffff;
      }
    }
  }

  .table-container {
    background: var(--surface-card, #ffffff);
    border-radius: var(--border-radius-md, 8px);
    overflow: hidden;
  }
}
</style>
