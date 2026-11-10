<template>
  <KModal
    :modelValue="props.isOpen"
    title="Customer Refund Authorization Modal"
    size="medium"
    @close="emit('close')"
  >
    <div class="refund-form-body">
      <div class="intro-alert">
        <p>Please confirm customer identity and telephone number before submitting refund.</p>
      </div>

      <div class="form-group">
        <KTextbox
          label="Customer Legal Name"
          placeholder="e.g. Jane Doe"
          v-model="customerName"
        />
      </div>

      <div class="form-group">
        <KMaskInput
          label="Customer Phone Number"
          mask="(###) ###-####"
          placeholder="(555) 000-0000"
          v-model="customerPhone"
        />
      </div>

      <div class="form-group">
        <KTextbox
          label="Refund Amount (USD)"
          placeholder="0.00"
          v-model="refundAmount"
        />
      </div>

      <div class="form-group">
        <KTextbox
          label="Reason for Refund"
          placeholder="Provide detailed justification..."
          v-model="refundReason"
        />
      </div>
    </div>

    <template #footer>
      <div class="modal-actions">
        <KButton type="secondary" @click="emit('close')">Cancel</KButton>
        <KButton type="danger" @click="handleSubmit">Confirm & Issue Refund</KButton>
      </div>
    </template>
  </KModal>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{
  isOpen: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'submitted', data: any): void
}>()

const customerName = ref('')
const customerPhone = ref('')
const refundAmount = ref('')
const refundReason = ref('')

function handleSubmit() {
  emit('submitted', {
    customerName: customerName.value,
    customerPhone: customerPhone.value,
    amount: parseFloat(refundAmount.value) || 0,
    reason: refundReason.value
  })
}
</script>

<style scoped>
.refund-form-body {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding: 1rem 0;
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}
</style>
