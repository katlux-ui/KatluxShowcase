<template lang="pug">
.dashboard-page
  h1 Executive Dashboard
  KGrid(:columns="12")
    KPanel(title="Quick Overview")
      p Welcome to the dashboard
      KButton(type="secondary" @click="refresh") Refresh Metrics
</template>

<script setup lang="ts">
function refresh() {
  console.log('refresh')
}
</script>

