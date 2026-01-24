<template lang="pug">
.UIDateTimePicker
	UIMaskTextbox(v-model="maskedModel" mask="99/99/9999" placeholder="MM-DD-YYYY" @click="textboxClicked" showClear)
	UIDropdown(v-model:isOpen="calendarShow")
		UICalendar(view="month" :viewCount="3" day="2025-06-13" :selectedDay="_date" @dayClicked="dateSelected" :definedDays="calendarDefinedDays" :markedDays="calendarMarkedDays")
</template>

<script lang="ts" setup>
import type {
	IMarkedDay,
	IDefinedDay,
} from '~/components/NUIToolkit/components/presentation/UICalendar/types'

const props = defineProps<{
	maskedModel: string
	calendarShow: boolean
	_date: any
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
</script>

<style lang="scss" scoped>
</style>
