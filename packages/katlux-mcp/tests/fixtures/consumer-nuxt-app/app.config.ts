// Nuxt App Configuration for Katlux Theme & Presets
export default defineAppConfig({
  katlux: {
    preset: 'custom',
    theme: {
      primaryColor: '#4f46e5',
      accentColor: '#06b6d4',
      borderRadius: '8px',
      darkMode: false
    },
    components: {
      KButton: {
        defaultVariant: 'primary',
        defaultSize: 'medium'
      }
    }
  }
})

