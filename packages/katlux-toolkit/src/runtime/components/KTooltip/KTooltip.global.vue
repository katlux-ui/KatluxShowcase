<script lang="ts" setup>
import { usePresetComponent } from '../../composables/usePresetComponent'
import KTooltipDefault from '../../presets/default/components/KTooltip/KTooltip.vue'

const presetComponent = usePresetComponent('KTooltip', KTooltipDefault)
</script>

<template lang="pug">
component(:is="presetComponent")
</template>
