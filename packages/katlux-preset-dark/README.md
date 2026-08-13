# @katlux/preset-dark

Dark mode design preset and CSS variables for the Katlux UI toolkit.

## Usage

In your `nuxt.config.ts`:

```ts
export default defineNuxtConfig({
  modules: [
    '@katlux/preset-dark'
  ]
})
```

And set active preset in `app.config.ts`:

```ts
export default defineAppConfig({
  katluxToolkit: {
    activePreset: 'dark'
  }
})
```
