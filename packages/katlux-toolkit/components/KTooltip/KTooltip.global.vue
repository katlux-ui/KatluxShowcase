<script lang="ts" setup>
import { usePresetComponent } from '../../composables/usePresetComponent'
import KTooltipDefault from '@katlux/toolkit/presets/default/components/KTooltip/KTooltip.vue'

const presetComponent = usePresetComponent('KTooltip', KTooltipDefault)
</script>

<template lang="pug">
component(:is="presetComponent")
</template>
