<script lang="ts" setup>
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import KContextMenuDefault from '@katlux/toolkit/templates/default/components/KContextMenu/KContextMenu.vue'

const templateComponent = useTemplateComponent('KContextMenu', KContextMenuDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
