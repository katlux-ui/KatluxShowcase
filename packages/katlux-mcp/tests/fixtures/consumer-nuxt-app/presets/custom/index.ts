/**
 * Custom Preset entry point for Katlux UI Toolkit.
 * Registers theme overrides, components, and CSS token configurations.
 */
import { defineKatluxPreset } from '@katlux/toolkit'

export default defineKatluxPreset({
  name: 'custom',
  theme: {
    primaryColor: '#4f46e5',
    accentColor: '#06b6d4',
    fontFamily: 'Inter, system-ui, sans-serif'
  },
  components: ['KButton'],
  tokens: {
    '--k-button-bg': '#4f46e5',
    '--k-button-bg-hover': '#4338ca',
    '--k-button-bg-active': '#3730a3',
    '--k-button-color': '#ffffff',
    '--k-button-radius': '8px',
    '--k-button-padding-x': '1.25rem',
    '--k-button-padding-y': '0.625rem',
    '--k-button-font-weight': '600',
    '--k-button-shadow': '0 1px 3px rgba(0, 0, 0, 0.1)'
  }
})

