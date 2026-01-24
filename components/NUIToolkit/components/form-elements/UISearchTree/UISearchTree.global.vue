<script lang="ts" setup>
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import UISearchTreeDefault from '../../../templates/default/components/UISearchTree/UISearchTree.vue'

const templateComponent = useTemplateComponent('UISearchTree', UISearchTreeDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
