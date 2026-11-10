<template>
  <div class="shared-provider-view">
    <h3>Shared Data Viewer</h3>
    <KDatatable :dataProvider="props.externalProvider" :pageSize="10" />
  </div>
</template>

<script setup lang="ts">
import type { ADataProvider } from '@katlux/providers'

const props = defineProps<{
  externalProvider: ADataProvider<any>
}>()
</script>

