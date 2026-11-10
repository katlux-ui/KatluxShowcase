<template>
  <div class="refunds-page-container">
    <header class="refunds-header">
      <div class="breadcrumbs">
        <span>Finance</span> / <span>Transactions</span> / <span>Refunds</span>
      </div>
      <h1>Customer Refund Processing & Chargebacks</h1>
      <p>Initiate merchant chargebacks, ledger adjustments, and audit customer refund transactions.</p>
    </header>

    <div class="refunds-summary-grid">
      <div class="summary-card">
        <span class="card-label">Total Processed (30d)</span>
        <span class="card-value">$14,290.00</span>
      </div>
      <div class="summary-card">
        <span class="card-label">Pending Reviews</span>
        <span class="card-value">12 transactions</span>
      </div>
      <div class="summary-card">
        <span class="card-label">Chargeback Ratio</span>
        <span class="card-value">0.14%</span>
      </div>
    </div>

    <div class="refunds-toolbar">
      <div class="search-filters">
        <input
          v-model="searchQuery"
          placeholder="Filter refunds by transaction ID or customer..."
          class="search-input"
        />
      </div>
      <KButton type="primary" @click="handleOpenRefundModal">
        + Process New Refund
      </KButton>
    </div>

    <div class="refunds-history-list">
      <div class="table-card">
        <p class="history-title">Recent Settled Refunds</p>
        <p class="history-sub">Audit trail of transactions submitted in the current billing cycle.</p>
      </div>
    </div>

    <RefundModal
      :isOpen="isModalActive"
      @close="isModalActive = false"
      @submitted="handleRefundSubmitted"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const isModalActive = ref(true)
const searchQuery = ref('')

function handleOpenRefundModal() {
  isModalActive.value = true
}

function handleRefundSubmitted(payload: any) {
  console.log('Refund processed:', payload)
  isModalActive.value = false
}
</script>

<style scoped>
.refunds-page-container {
  padding: 1.5rem;
}
.refunds-header {
  margin-bottom: 1.25rem;
  border-bottom: 1px solid #e5e7eb;
  padding-bottom: 1rem;
}
.refunds-summary-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
  margin-bottom: 1.5rem;
}
.summary-card {
  background: #ffffff;
  border: 1px solid #e5e7eb;
  padding: 1rem;
  border-radius: 8px;
  display: flex;
  flex-direction: column;
}
.card-label {
  font-size: 0.875rem;
  color: #6b7280;
}
.card-value {
  font-size: 1.5rem;
  font-weight: 700;
  margin-top: 0.25rem;
}
.refunds-toolbar {
  display: flex;
  justify-content: space-between;
  margin-bottom: 1.5rem;
}
.search-input {
  width: 320px;
  padding: 0.5rem;
  border-radius: 6px;
  border: 1px solid #d1d5db;
}
</style>
