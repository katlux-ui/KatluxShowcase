<script lang="ts" setup>
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import KAlertDefault from '@katlux/toolkit/templates/default/components/KAlert/KAlert.vue'

const templateComponent = useTemplateComponent('KAlert', KAlertDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
