# Template System Architecture Decision

## Problem

The current implementation has templates hardcoded in `.global.vue` files with `v-if` switching. The external template files in `~/templates/modern/` are not actually being used - they're just imported for styles.

## Solution: Component-Based Template System

Instead of hardcoded templates, we'll create separate template components that can be dynamically loaded.

### New Structure

```
UIButton/
├── UIButton.global.vue          # Main component (uses logic + loads template)
├── UIButton.logic.ts            # Business logic
├── UIButtonDefault.vue          # Default template component
└── templates/default/           # Default styles
    └── UIButton.scss

templates/modern/
└── UIButton/
    ├── UIButtonModern.vue       # Modern template component  
    └── UIButton.scss            # Modern styles
```

### How It Works

1. **UIButton.global.vue** - Main component that:
   - Uses the logic composable
   - Dynamically loads the appropriate template component
   - Passes props/slots to the template component

2. **UIButtonDefault.vue** - Default template component:
   - Pure presentation
   - Receives props from main component
   - Uses default styles

3. **UIButtonModern.vue** - Modern template component:
   - Pure presentation
   - Receives same props
   - Uses modern styles
   - Can add new features (like icon slot)

### Benefits

- ✅ External templates are actually used
- ✅ True dynamic loading
- ✅ Easy to add new templates
- ✅ Clean separation of concerns
- ✅ Templates can be in user's project
- ✅ No bundling of unused templates

### Implementation

The main component will use dynamic component loading:

```vue
<component 
  :is="templateComponent" 
  v-bind="$props" 
  v-bind="logicState"
>
  <template v-for="(_, slot) in $slots" #[slot]="scope">
    <slot :name="slot" v-bind="scope" />
  </template>
</component>
```

This way, the template files in `~/templates/modern/` will be the actual source of truth!
