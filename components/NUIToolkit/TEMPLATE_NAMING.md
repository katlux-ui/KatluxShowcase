# Template Naming Convention

## File Structure

Template files are organized by template name in folders, with component files using just the component name:

```
templates/{templateName}/{ComponentName}/{ComponentName}.vue
```

### Examples

| Template Name (config) | File Path |
|------------------------|-----------|
| `modern` | `templates/modern/UIButton/UIButton.vue` |
| `dark` | `templates/dark/UIButton/UIButton.vue` |
| `minimal` | `templates/minimal/UIButton/UIButton.vue` |
| `my-custom-theme` | `templates/my-custom-theme/UIButton/UIButton.vue` |
| `dark-mode` | `templates/dark-mode/UIButton/UIButton.vue` |
| `glassmorphic` | `templates/glassmorphic/UIButton/UIButton.vue` |

**Note**: The template name is in the folder path, not the file name!

### Complete Structure Example

For a template named `my-custom-theme`:

```
templates/my-custom-theme/
└── UIButton/
    └── UIButton.vue
```

The component file is simply `UIButton.vue` - the template name comes from the folder!

### Configuration

In `app.config.ts`:

```typescript
export default defineAppConfig({
  nuitoolkit: {
    activeTemplate: 'my-custom-theme', // Will load from templates/my-custom-theme/
  },
})
```

### How It Works

1. **Template name from config**: `'my-custom-theme'`
2. **Resolve component**: The system dynamically imports the component from `~/templates/my-custom-theme/UIButton/UIButton.vue`

### No Hardcoding!

The component loader is fully parametric. You can create any template name you want:

- `activeTemplate: 'glassmorphic'` → loads `templates/glassmorphic/UIButton/UIButton.vue`
- `activeTemplate: 'retro'` → loads `templates/retro/UIButton/UIButton.vue`
- `activeTemplate: 'neon'` → loads `templates/neon/UIButton/UIButton.vue`

Just create the corresponding component file and it will work automatically!
