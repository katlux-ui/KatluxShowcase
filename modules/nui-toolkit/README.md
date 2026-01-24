Add this to vite config

  vite: {
	css: {
	  preprocessorOptions: {
		scss: {
		  additionalData: `
		  @use "@/components/NUIToolkit/templates/default/assets/scss/index.scss" as *;
		  `,
		},
	  },
	},
  },