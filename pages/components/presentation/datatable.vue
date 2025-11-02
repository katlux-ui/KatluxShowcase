<template lang="pug">
UIGrid(:flex-child="true")
	UIPanel
		template(#header)
			h3 Datatable with client side data provider and name&email filter
		ClientOnly
			UIGrid
				UIGrid(align="center")
					UITextbox(v-model="name" placeholder="Name search...")
					UITextbox(v-model="email" placeholder="Email search...")
					UICombobox.combobox-filter(:dataProvider="comboboxDataProvider" v-model="selectedItem" maxSelectedDisplay="3" multiSelect searchbox :placeholder="'Select an item'")
					span Filtered: {{ filteredCount }} / Total: {{ totalCount }}
				Datatable(
					:dataProvider="clientSideDataProvider"
					:visibleFields="visibleFields"
					:rowActions="rowActions"
					:bulkActions="bulkActions"
		)
	UIPanel
		template(#header)
			h3 Datatable with server side data provider without bulkActions nor rowActions
		ClientOnly
			Datatable(
				:dataProvider="serverSideDataProvider"
				:visibleFields="visibleFields"
				:rowActions="rowActions"
				:bulkActions="bulkActions"
		)
	UIPanel
		template(#header)
			h3 Datatable with empty server side data provider
		ClientOnly
			Datatable(
				:dataProvider="serverSideDataProvider2"
				:visibleFields="visibleFields"
				:rowActions="rowActions"
				:bulkActions="bulkActions"
		)
</template>

<script lang="ts" setup>
	import { CClientSideDataProvider } from '~/components/UIToolkit/presentation/UIDatatable/CClientSideDataProvider'
	import { CServerSideDataProvider } from '~/components/UIToolkit/presentation/UIDatatable/CServerSideDataProvider'
	import type {
		TDataRow,
		IDataResult,
		IDataFilter,
	} from '~/components/UIToolkit/presentation/UIDatatable/types'
	import { EDataFilterOperator } from '~/components/UIToolkit/presentation/UIDatatable/types'
	// Generate 10,000 records
	const generateRows = () => {
		const firstNames = [
			'John',
			'Jane',
			'Michael',
			'Sarah',
			'David',
			'Lisa',
			'Robert',
			'Jennifer',
			'Christopher',
			'Amanda',
			'Daniel',
			'Jessica',
			'Matthew',
			'Ashley',
			'James',
			'Stephanie',
			'Andrew',
			'Nicole',
			'Kevin',
			'Rachel',
			'Ryan',
			'Lauren',
			'Brandon',
			'Megan',
			'Tyler',
			'Samantha',
			'Justin',
			'Brittany',
			'Nathan',
			'Kayla',
			'Jonathan',
			'Crystal',
			'Aaron',
			'Danielle',
			'Zachary',
			'Heather',
			'Jordan',
			'Monica',
			'Austin',
			'Tiffany',
			'Caleb',
			'Vanessa',
			'Ethan',
			'Maria',
			'Noah',
			'Angela',
			'Lucas',
			'Rebecca',
			'Gabriel',
			'Michelle',
			'Isaac',
			'Kimberly',
			'Owen',
			'Christina',
			'Landon',
			'Stephanie',
			'Hunter',
			'Amber',
			'Connor',
			'Sara',
			'Carter',
			'Kelly',
			'Wyatt',
			'Amy',
			'Eli',
			'Laura',
			'Mason',
			'Lisa',
			'Logan',
			'Nancy',
			'Sebastian',
			'Donna',
			'Henry',
			'Carol',
			'Jack',
			'Ruth',
			'Owen',
			'Sharon',
			'Luke',
			'Deborah',
			'Grayson',
			'Janet',
			'Jaxon',
			'Diane',
			'Maverick',
			'Frances',
			'Elias',
			'Kathryn',
			'Theodore',
			'Virginia',
			'Asher',
			'Beverly',
			'Silas',
			'Dorothy',
			'Josiah',
			'Betty',
			'Ezra',
			'Helen',
			'Miles',
			'Alice',
		]

		const lastNames = [
			'Doe',
			'Smith',
			'Johnson',
			'Williams',
			'Brown',
			'Davis',
			'Miller',
			'Wilson',
			'Moore',
			'Taylor',
			'Anderson',
			'Thomas',
			'Jackson',
			'White',
			'Harris',
			'Martin',
			'Thompson',
			'Garcia',
			'Martinez',
			'Robinson',
			'Clark',
			'Rodriguez',
			'Lewis',
			'Lee',
			'Walker',
			'Hall',
			'Allen',
			'Young',
			'King',
			'Wright',
			'Lopez',
			'Hill',
			'Scott',
			'Green',
			'Adams',
			'Baker',
			'Gonzalez',
			'Nelson',
			'Carter',
			'Mitchell',
			'Perez',
			'Roberts',
			'Turner',
			'Phillips',
			'Campbell',
			'Parker',
			'Evans',
			'Edwards',
			'Collins',
			'Stewart',
			'Sanchez',
			'Morris',
			'Rogers',
			'Reed',
			'Cook',
			'Morgan',
			'Bell',
			'Murphy',
			'Bailey',
			'Rivera',
			'Cooper',
			'Richardson',
			'Cox',
			'Howard',
			'Ward',
			'Torres',
			'Peterson',
			'Gray',
			'Ramirez',
			'James',
			'Watson',
			'Brooks',
			'Kelly',
			'Sanders',
			'Price',
			'Bennett',
			'Wood',
			'Barnes',
			'Ross',
			'Henderson',
			'Coleman',
			'Jenkins',
			'Perry',
			'Powell',
			'Long',
			'Patterson',
			'Hughes',
			'Flores',
			'Washington',
			'Butler',
			'Simmons',
			'Foster',
			'Gonzales',
			'Bryant',
			'Alexander',
			'Russell',
			'Griffin',
			'Diaz',
			'Hayes',
			'Myers',
		]

		const dataRows = []
		const comboboxRows = []
		for (let i = 1; i <= 10000; i++) {
			const firstName =
				firstNames[Math.floor(Math.random() * firstNames.length)]
			const lastName =
				lastNames[Math.floor(Math.random() * lastNames.length)]
			const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`

			dataRows.push({
				id: i,
				name: `${firstName} ${lastName}`,
				email: email,
			})
			comboboxRows.push({
				label: email,
				value: email,
			})
		}
		return { dataRows, comboboxRows }
	}
	const rows = generateRows()

	const datatableAllData = ref(rows.dataRows)
	const comboboxRows = ref(rows.comboboxRows)
	const name = ref('')
	const email = ref('')
	const selectedItem = ref()

	const visibleFields = ref(['name', 'email'])

	const rowActions = [
		{
			label: 'Edit',
			action: (selectedRow: TDataRow) => {
				console.log('edit', selectedRow)
			},
		},
		{
			label: 'Delete',
			action: (selectedRow: TDataRow) => {
				console.log('delete', selectedRow)
			},
		},
	]

	const bulkActions = [
		{
			label: 'Delete',
			action: (selectedRows: TDataRow[], selectAll: boolean) => {
				console.log('delete', selectedRows, selectAll)
			},
		},
		{
			label: 'Edit',
			action: (selectedRows: TDataRow[], selectAll: boolean) => {
				console.log('edit', selectedRows, selectAll)
			},
		},
		{
			label: 'More',
			action: (selectedRows: TDataRow[], selectAll: boolean) => {
				console.log('more', selectedRows, selectAll)
			},
		},
		{
			label: 'Even More',
			action: (selectedRows: TDataRow[], selectAll: boolean) => {
				console.log('even more', selectedRows, selectAll)
			},
		},
		{
			label: 'More More',
			action: (selectedRows: TDataRow[], selectAll: boolean) => {
				console.log('even more', selectedRows, selectAll)
			},
		},
	]
	const clientSideDataProvider = new CClientSideDataProvider(
		datatableAllData.value
	)
	clientSideDataProvider.setBulkActions(bulkActions).setRowActions(rowActions)
	const comboboxDataProvider = new CClientSideDataProvider(comboboxRows.value)
	comboboxDataProvider.pageSize.value = 100

	const filteredCount = computed(
		() => clientSideDataProvider.filteredData.value.length
	)
	const totalCount = computed(
		() => clientSideDataProvider.allData.value.length
	)

	void visibleFields.value
	void filteredCount.value
	void totalCount.value
	void selectedItem.value
	void comboboxDataProvider

	watch(
		() => [name.value, email.value, selectedItem.value],
		([nameValue, emailValue, selectedValue]) => {
			const filters: IDataFilter[] = []

			const nameText = String(nameValue || '')
				.trim()
				.toLowerCase()
			const emailText = String(emailValue || '')
				.trim()
				.toLowerCase()

			if (nameText) {
				filters.push({
					operator: EDataFilterOperator.In,
					field: { name: nameText },
					active: true,
				})
			}

			if (emailText) {
				filters.push({
					operator: EDataFilterOperator.In,
					field: { email: emailText },
					active: true,
				})
			}

			if (selectedValue) {
				if (Array.isArray(selectedValue) && selectedValue.length > 0) {
					const orFilters: IDataFilter[] = selectedValue
						.filter((it) => it && it.label)
						.map((it) => ({
							operator: EDataFilterOperator.Equal,
							field: { email: it.label },
							active: true,
						}))
					if (orFilters.length > 0) {
						filters.push({
							operator: EDataFilterOperator.Or,
							field: orFilters,
							active: true,
						})
					}
				} else if (
					(selectedValue as { label?: string } | null)?.label
				) {
					filters.push({
						operator: EDataFilterOperator.Equal,
						field: {
							email: (selectedValue as { label: string }).label,
						},
						active: true,
					})
				}
			}

			const filter: IDataFilter = {
				operator: EDataFilterOperator.And,
				field: filters,
				active: filters.length > 0,
			}

			clientSideDataProvider.filter.value = filter as IDataFilter
		}
	)

	const serverSideDataProvider = new CServerSideDataProvider()
	serverSideDataProvider.setPageDataHandler(
		(currentPage: number, pageSize: number): IDataResult => {
			const startIndex = (currentPage - 1) * pageSize
			const endIndex = startIndex + pageSize
			return {
				rows: datatableAllData.value.slice(startIndex, endIndex),
				rowCount: datatableAllData.value.length,
			}
		}
	)
	//serverSideDataProvider.setBulkActions(bulkActions).setRowActions(rowActions)

	const serverSideDataProvider2 = new CServerSideDataProvider()
	serverSideDataProvider2.setPageDataHandler(
		(currentPage: number, pageSize: number) => {
			console.log(currentPage, pageSize)
			return {
				rows: [],
				rowCount: 0,
			}
		}
	)
	serverSideDataProvider2
		.setBulkActions(bulkActions)
		.setRowActions(rowActions)
</script>

<style lang="scss" scoped>
	.combobox-filter {
		width: 500px;
	}
</style>
