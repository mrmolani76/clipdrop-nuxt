import { validateDownload, parseLink, providerError } from '../../shared/tunelio.mjs'
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const config = useRuntimeConfig(event)
  if (!config.tunelioApiKey) throw createError({statusCode:503,statusMessage:'Download API is not configured.'})
  const input = await readBody(event)
  let query
  try { query = validateDownload(input, config.approvedVideoIds) }
  catch (e) { throw createError({statusCode:e.status || 400,statusMessage:e.message}) }
  // Never send the secret or upstream error body back to the client.
  let data
  try {
    data = await $fetch('https://tunelio.dev/create', {
      method:'GET', query, headers:{Authorization:'Bearer '+config.tunelioApiKey, Accept:'application/json'}, retry:0, timeout:20000
    })
  } catch (e) {
    const failure=providerError(e.statusCode || e.response?.status)
    throw createError({statusCode:failure.status,statusMessage:failure.message})
  }
  try { return parseLink(data, input.format) }
  catch { throw createError({statusCode:502,statusMessage:'Provider returned an invalid download link.'}) }
})
