<script lang="ts" setup>
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import KSearchTreeDefault from '@katlux/toolkit/templates/default/components/KSearchTree/KSearchTree.vue'

const templateComponent = useTemplateComponent('KSearchTree', KSearchTreeDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
