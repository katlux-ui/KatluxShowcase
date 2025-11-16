import { defineStore } from 'pinia'
import { CServerSideDataProvider } from '~/components/UIToolkit/presentation/UIDatatable/CServerSideDataProvider'

export const useDataProviderStore = defineStore('serverSideDataProvider', {
	state: () => ({
		//dataProvider: new CServerSideDataProvider() as CServerSideDataProvider
	})
})