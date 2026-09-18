# Bugs Tracker

## Open Bugs
*None currently open.*

## Resolved Bugs
- [x] **Default Preset Bulk Actions Issue**: When the app opened with the default preset selected while a previously saved cookie or state existed, the data table bulk actions appeared on top (as they do in the modern preset) due to unsynchronized initial state between `AppHeader`, `appConfig`, and `PresetResolver`. Fixed by synchronizing `useState('katlux-active-preset-state')`, `presetCookie`, `appConfig.katluxToolkit.activePreset`, and `PresetResolver` across initial load and reactive updates.
