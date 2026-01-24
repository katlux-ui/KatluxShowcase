<script lang="ts" setup>
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import UITooltipDefault from '@nui/toolkit/templates/default/components/UITooltip/UITooltip.vue'

const templateComponent = useTemplateComponent('UITooltip', UITooltipDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
