import { defineStore } from 'pinia'
import { CServerSideDataProvider } from '~/components/NUIToolkit/services/DataProvider/CServerSideDataProvider'

export const useDataProviderStore = defineStore('serverSideDataProvider', {
	state: () => ({
		//dataProvider: new CServerSideDataProvider() as CServerSideDataProvider
	})
})