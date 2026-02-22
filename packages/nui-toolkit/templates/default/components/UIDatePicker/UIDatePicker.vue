<template lang="pug">
.UIDatePicker
	UIMaskTextbox(v-model="maskedModel" :key="maskedModel" :mask="format" :placeholder="format" @click="textboxClicked" showClear)
	UIDropdown(v-model:isOpen="calendarShow" fullWidth)
		UICalendar(view="month" :viewCount="1" :day="calendarDay" :selectedDay="_date" @dayClicked="dateSelected" :definedDays="calendarDefinedDays" :markedDays="calendarMarkedDays")
</template>

<script lang="ts" setup>
import { computed, watch } from 'vue'
import type {
	IMarkedDay,
	IDefinedDay,
} from '@nui/toolkit/components/UICalendar/types.ts'

const props = defineProps<{
	maskedModel: string
	calendarShow: boolean
	_date: any
	calendarDay: Date | string
	format: string
	calendarDefinedDays: IDefinedDay[]
	calendarMarkedDays: IMarkedDay[]
	textboxClicked: () => void
	dateSelected: (date: Date) => void
}>()

const emit = defineEmits<{
	(e: 'update:maskedModel', value: string): void
	(e: 'update:calendarShow', value: boolean): void
}>()

const maskedModel = computed({
	get: () => props.maskedModel,
	set: (value) => emit('update:maskedModel', value)
})

const calendarShow = computed({
	get: () => props.calendarShow,
	set: (value) => emit('update:calendarShow', value)
})

// Debug: watch prop changes
watch(() => props.maskedModel, (newVal) => {
	console.log('Template component received new maskedModel prop:', newVal)
})
</script>

<style lang="scss" scoped>
</style>
