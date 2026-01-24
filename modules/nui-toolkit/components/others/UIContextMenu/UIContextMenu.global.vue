<script lang="ts" setup>
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import UIContextMenuDefault from '@nui/toolkit/templates/default/components/UIContextMenu/UIContextMenu.vue'

const templateComponent = useTemplateComponent('UIContextMenu', UIContextMenuDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
