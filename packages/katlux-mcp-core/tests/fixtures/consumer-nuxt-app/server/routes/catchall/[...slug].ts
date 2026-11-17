export default defineEventHandler((event) => {
  return {
    catchall: true,
    slug: event.context.params?.slug
  }
})

