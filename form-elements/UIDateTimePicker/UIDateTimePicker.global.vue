<template lang="pug">
	UIMaskTextbox(v-model="maskedModel" mask="99/99/9999" placeholder="MM-DD-YYYY" @click="textboxClicked" showClear)
	UIDropdown(v-model:isOpen="calendarShow")
		UICalendar(view="month" :viewCount="3" day="2025-06-13" :selectedDay="_date" @dayClicked="dateSelected" :definedDays="calendarDefinedDays" :markedDays="calendarMarkedDays")
</template>
<script lang="ts" setup>
	const _date = ref<Date | String>('')
	import type {
		IMarkedDay,
		IDefinedDay,
		IRecurringDate,
	} from '~/components/NUIToolkit/presentation/UICalendar/types'
	const maskedModel = ref<String>('')
	const calendarShow = ref(false)

	const props = defineProps({
		format: {
			type: String,
			default: 'DD-MM-YYYY',
		},
		calendarDefinedDays: {
			type: Array as PropType<IDefinedDay[]>,
			default: () => [],
		},

		calendarMarkedDays: {
			type: Array as PropType<IMarkedDay[]>,
			default: () => [],
		},
	})
	const textboxClicked = () => {
		calendarShow.value = true
	}

	const dateSelected = (date: Date) => {
		_date.value = date
		maskedModel.value = formatDate(date)
	}
	const formatDate = (date: Date): String => {
		const day = date.getDate().toString().padStart(2, '0') // Pad with '0' for two digits
		const month = (date.getMonth() + 1).toString().padStart(2, '0') // Remember to add 1
		const year = date.getFullYear()

		const customFormat = `${day}-${month}-${year}`
		return customFormat
	}
	watch(
		() => _date,
		(newValue) => {}
	)
	onMounted(() => {
		maskedModel.value = _date.value.toString()
	})
	/* textbox veya button olacak. tıklayınca calendar açılabilecek. */
</script>
<style lang="scss"></style>
