<script lang="ts" setup>
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import KTooltipDefault from '@katlux/toolkit/templates/default/components/KTooltip/KTooltip.vue'

const templateComponent = useTemplateComponent('KTooltip', KTooltipDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
