Add this to vite config

  vite: {
	css: {
	  preprocessorOptions: {
		scss: {
		  additionalData: `
		  @use "@/components/NUIToolkit/assets/scss/colors.scss" as *;
		  @use "@/components/NUIToolkit/assets/scss/variables.scss" as *;
		  @use "@/components/NUIToolkit/assets/scss/mixins.scss" as *;
		  `,
		},
	  },
	},
  },