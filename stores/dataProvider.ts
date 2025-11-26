import { defineStore } from 'pinia'
import { CServerSideDataProvider } from '~/components/UIToolkit/services/CServerSideDataProvider'

export const useDataProviderStore = defineStore('serverSideDataProvider', {
	state: () => ({
		//dataProvider: new CServerSideDataProvider() as CServerSideDataProvider
	})
})