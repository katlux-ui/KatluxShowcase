<script lang="ts" setup>
import { usePresetComponent } from '#toolkit/composables/usePresetComponent'
import { KProductListItemDefaultProps } from './KProductListItem.logic'
import KProductListItemDefault from './KProductListItem.vue'

const props = defineProps(KProductListItemDefaultProps)
const presetComponent = usePresetComponent('KProductListItem', KProductListItemDefault)
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="props")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
