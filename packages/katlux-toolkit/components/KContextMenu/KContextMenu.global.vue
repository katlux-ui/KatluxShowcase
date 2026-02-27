<script lang="ts" setup>
import { usePresetComponent } from '../../composables/usePresetComponent'
import KContextMenuDefault from '@katlux/toolkit/presets/default/components/KContextMenu/KContextMenu.vue'

const presetComponent = usePresetComponent('KContextMenu', KContextMenuDefault)
</script>

<template lang="pug">
component(:is="presetComponent")
</template>
