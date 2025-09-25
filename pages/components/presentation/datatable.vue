<template lang="pug">
	UIPanel
		template(#header)
			h3 Datatable
		Datatable(
			:dataProvider="dataProvider"
			:visibleFields="visibleFields"
			:keyField="keyField"
			:rowActions="rowActions"
			:bulkActions="bulkActions"
		)
</template>

<script lang="ts" setup>
	import { ClientSideDataProvider } from '~/components/UIToolkit/presentation/UIDatatable/ClientSideDataProvider'

	const rows = ref([
		{ id: 1, name: 'John Doe', email: 'john.doe@example.com' },
		{ id: 2, name: 'Jane Smith', email: 'jane.smith@example.com' },
		{
			id: 3,
			name: 'Michael Johnson',
			email: 'michael.johnson@example.com',
		},
		{ id: 4, name: 'Sarah Williams', email: 'sarah.williams@example.com' },
		{ id: 5, name: 'David Brown', email: 'david.brown@example.com' },
		{ id: 6, name: 'Lisa Davis', email: 'lisa.davis@example.com' },
		{ id: 7, name: 'Robert Miller', email: 'robert.miller@example.com' },
		{
			id: 8,
			name: 'Jennifer Wilson',
			email: 'jennifer.wilson@example.com',
		},
		{
			id: 9,
			name: 'Christopher Moore',
			email: 'christopher.moore@example.com',
		},
		{ id: 10, name: 'Amanda Taylor', email: 'amanda.taylor@example.com' },
		{
			id: 11,
			name: 'Daniel Anderson',
			email: 'daniel.anderson@example.com',
		},
		{ id: 12, name: 'Jessica Thomas', email: 'jessica.thomas@example.com' },
		{
			id: 13,
			name: 'Matthew Jackson',
			email: 'matthew.jackson@example.com',
		},
		{ id: 14, name: 'Ashley White', email: 'ashley.white@example.com' },
		{ id: 15, name: 'James Harris', email: 'james.harris@example.com' },
		{
			id: 16,
			name: 'Stephanie Martin',
			email: 'stephanie.martin@example.com',
		},
		{
			id: 17,
			name: 'Andrew Thompson',
			email: 'andrew.thompson@example.com',
		},
		{ id: 18, name: 'Nicole Garcia', email: 'nicole.garcia@example.com' },
		{ id: 19, name: 'Kevin Martinez', email: 'kevin.martinez@example.com' },
		{
			id: 20,
			name: 'Rachel Robinson',
			email: 'rachel.robinson@example.com',
		},
		{ id: 21, name: 'Ryan Clark', email: 'ryan.clark@example.com' },
		{
			id: 22,
			name: 'Lauren Rodriguez',
			email: 'lauren.rodriguez@example.com',
		},
		{ id: 23, name: 'Brandon Lewis', email: 'brandon.lewis@example.com' },
		{ id: 24, name: 'Megan Lee', email: 'megan.lee@example.com' },
		{ id: 25, name: 'Tyler Walker', email: 'tyler.walker@example.com' },
		{ id: 26, name: 'Samantha Hall', email: 'samantha.hall@example.com' },
		{ id: 27, name: 'Justin Allen', email: 'justin.allen@example.com' },
		{ id: 28, name: 'Brittany Young', email: 'brittany.young@example.com' },
		{ id: 29, name: 'Nathan King', email: 'nathan.king@example.com' },
		{ id: 30, name: 'Kayla Wright', email: 'kayla.wright@example.com' },
		{ id: 31, name: 'Jonathan Lopez', email: 'jonathan.lopez@example.com' },
		{ id: 32, name: 'Crystal Hill', email: 'crystal.hill@example.com' },
		{ id: 33, name: 'Aaron Scott', email: 'aaron.scott@example.com' },
		{ id: 34, name: 'Danielle Green', email: 'danielle.green@example.com' },
		{ id: 35, name: 'Zachary Adams', email: 'zachary.adams@example.com' },
		{ id: 36, name: 'Heather Baker', email: 'heather.baker@example.com' },
		{
			id: 37,
			name: 'Jordan Gonzalez',
			email: 'jordan.gonzalez@example.com',
		},
		{ id: 38, name: 'Monica Nelson', email: 'monica.nelson@example.com' },
		{ id: 39, name: 'Austin Carter', email: 'austin.carter@example.com' },
		{
			id: 40,
			name: 'Tiffany Mitchell',
			email: 'tiffany.mitchell@example.com',
		},
		{ id: 41, name: 'Caleb Perez', email: 'caleb.perez@example.com' },
		{
			id: 42,
			name: 'Vanessa Roberts',
			email: 'vanessa.roberts@example.com',
		},
		{ id: 43, name: 'Ethan Turner', email: 'ethan.turner@example.com' },
		{ id: 44, name: 'Maria Phillips', email: 'maria.phillips@example.com' },
		{ id: 45, name: 'Noah Campbell', email: 'noah.campbell@example.com' },
		{ id: 46, name: 'Angela Parker', email: 'angela.parker@example.com' },
		{ id: 47, name: 'Lucas Evans', email: 'lucas.evans@example.com' },
		{
			id: 48,
			name: 'Rebecca Edwards',
			email: 'rebecca.edwards@example.com',
		},
		{
			id: 49,
			name: 'Gabriel Collins',
			email: 'gabriel.collins@example.com',
		},
		{
			id: 50,
			name: 'Michelle Stewart',
			email: 'michelle.stewart@example.com',
		},
		{ id: 51, name: 'Isaac Sanchez', email: 'isaac.sanchez@example.com' },
		{
			id: 52,
			name: 'Kimberly Morris',
			email: 'kimberly.morris@example.com',
		},
		{ id: 53, name: 'Owen Rogers', email: 'owen.rogers@example.com' },
		{ id: 54, name: 'Christina Reed', email: 'christina.reed@example.com' },
		{ id: 55, name: 'Landon Cook', email: 'landon.cook@example.com' },
		{
			id: 56,
			name: 'Stephanie Morgan',
			email: 'stephanie.morgan@example.com',
		},
		{ id: 57, name: 'Hunter Bell', email: 'hunter.bell@example.com' },
		{ id: 58, name: 'Amber Murphy', email: 'amber.murphy@example.com' },
		{ id: 59, name: 'Connor Bailey', email: 'connor.bailey@example.com' },
		{ id: 60, name: 'Sara Rivera', email: 'sara.rivera@example.com' },
		{ id: 61, name: 'Carter Cooper', email: 'carter.cooper@example.com' },
		{
			id: 62,
			name: 'Kelly Richardson',
			email: 'kelly.richardson@example.com',
		},
		{ id: 63, name: 'Wyatt Cox', email: 'wyatt.cox@example.com' },
		{ id: 64, name: 'Amy Howard', email: 'amy.howard@example.com' },
		{ id: 65, name: 'Eli Ward', email: 'eli.ward@example.com' },
		{ id: 66, name: 'Laura Torres', email: 'laura.torres@example.com' },
		{ id: 67, name: 'Mason Peterson', email: 'mason.peterson@example.com' },
		{ id: 68, name: 'Lisa Gray', email: 'lisa.gray@example.com' },
		{ id: 69, name: 'Logan Ramirez', email: 'logan.ramirez@example.com' },
		{ id: 70, name: 'Nancy James', email: 'nancy.james@example.com' },
		{
			id: 71,
			name: 'Sebastian Watson',
			email: 'sebastian.watson@example.com',
		},
		{ id: 72, name: 'Donna Brooks', email: 'donna.brooks@example.com' },
		{ id: 73, name: 'Henry Kelly', email: 'henry.kelly@example.com' },
		{ id: 74, name: 'Carol Sanders', email: 'carol.sanders@example.com' },
		{ id: 75, name: 'Jack Price', email: 'jack.price@example.com' },
		{ id: 76, name: 'Ruth Bennett', email: 'ruth.bennett@example.com' },
		{ id: 77, name: 'Owen Wood', email: 'owen.wood@example.com' },
		{ id: 78, name: 'Sharon Barnes', email: 'sharon.barnes@example.com' },
		{ id: 79, name: 'Luke Ross', email: 'luke.ross@example.com' },
		{
			id: 80,
			name: 'Deborah Henderson',
			email: 'deborah.henderson@example.com',
		},
		{
			id: 81,
			name: 'Grayson Coleman',
			email: 'grayson.coleman@example.com',
		},
		{ id: 82, name: 'Janet Jenkins', email: 'janet.jenkins@example.com' },
		{ id: 83, name: 'Jaxon Perry', email: 'jaxon.perry@example.com' },
		{ id: 84, name: 'Diane Powell', email: 'diane.powell@example.com' },
		{ id: 85, name: 'Maverick Long', email: 'maverick.long@example.com' },
		{
			id: 86,
			name: 'Frances Patterson',
			email: 'frances.patterson@example.com',
		},
		{ id: 87, name: 'Elias Hughes', email: 'elias.hughes@example.com' },
		{ id: 88, name: 'Kathryn Flores', email: 'kathryn.flores@example.com' },
		{
			id: 89,
			name: 'Theodore Washington',
			email: 'theodore.washington@example.com',
		},
		{
			id: 90,
			name: 'Virginia Butler',
			email: 'virginia.butler@example.com',
		},
		{ id: 91, name: 'Asher Simmons', email: 'asher.simmons@example.com' },
		{ id: 92, name: 'Beverly Foster', email: 'beverly.foster@example.com' },
		{ id: 93, name: 'Silas Gonzales', email: 'silas.gonzales@example.com' },
		{ id: 94, name: 'Dorothy Bryant', email: 'dorothy.bryant@example.com' },
		{
			id: 95,
			name: 'Josiah Alexander',
			email: 'josiah.alexander@example.com',
		},
		{ id: 96, name: 'Betty Russell', email: 'betty.russell@example.com' },
		{ id: 97, name: 'Ezra Griffin', email: 'ezra.griffin@example.com' },
		{ id: 98, name: 'Helen Diaz', email: 'helen.diaz@example.com' },
		{ id: 99, name: 'Miles Hayes', email: 'miles.hayes@example.com' },
		{ id: 100, name: 'Alice Myers', email: 'alice.myers@example.com' },
	])
	const dataProvider = new ClientSideDataProvider(rows.value)
	const visibleFields = ref(['name', 'email'])

	const keyField = ref('id')

	const rowActions = ref([
		{ label: 'Edit', action: () => {} },
		{ label: 'Delete', action: () => {} },
	])

	const bulkActions = ref([
		{
			label: 'Delete',
			action: (selectedRows: any) => {
				console.log('action', selectedRows)
			},
		},
		{
			label: 'Edit',
			action: (selectedRows: any) => {
				console.log('action', selectedRows)
			},
		},
		{
			label: 'More',
			action: (selectedRows: any) => {
				console.log('action', selectedRows)
			},
		},
		{
			label: 'Even More',
			action: (selectedRows: any) => {
				console.log('action', selectedRows)
			},
		},
	])
</script>

<style lang="sass"></style>
