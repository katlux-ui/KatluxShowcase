Add this to vite config

  vite: {
	css: {
	  preprocessorOptions: {
		scss: {
		  additionalData: `
		  @use "@/packages/katlux-toolkit/templates/default/assets/scss/index.scss" as *;
		  `,
		},
	  },
	},
  },