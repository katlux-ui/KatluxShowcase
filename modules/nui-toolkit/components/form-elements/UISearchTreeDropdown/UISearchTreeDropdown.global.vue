<script lang="ts" setup>
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import UISearchTreeDropdownDefault from '@nui/toolkit/templates/default/components/UISearchTreeDropdown/UISearchTreeDropdown.vue'

const templateComponent = useTemplateComponent('UISearchTreeDropdown', UISearchTreeDropdownDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
