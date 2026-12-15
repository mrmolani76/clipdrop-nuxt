import { youtubeId } from '../../shared/media.mjs'
export default defineEventHandler(async (event) => {
  const raw = getQuery(event).url
  const id = typeof raw === 'string' && raw.length < 2048 ? youtubeId(raw) : null
  if (!id) throw createError({ statusCode: 400, statusMessage: 'Invalid YouTube URL' })
  const watchUrl = `https://www.youtube.com/watch?v=${id}`
  const endpoint = new URL('https://www.youtube.com/oembed')
  endpoint.searchParams.set('url', watchUrl)
  endpoint.searchParams.set('format', 'json')
  try {
    const data = await $fetch(endpoint.href, { timeout: 7000, retry: 0 })
    return { id, watchUrl, title: data.title || 'YouTube video', author: data.author_name || '', thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }
  } catch {
    throw createError({ statusCode: 502, statusMessage: 'YouTube preview unavailable. The video may be private or restricted.' })
  }
})
