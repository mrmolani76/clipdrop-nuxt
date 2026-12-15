<script setup>
import { youtubeId, directUrl, outputArgs } from '../shared/media.mjs'
const tabs = [{ id: 'youtube', label: 'YouTube', icon: '▶' }, { id: 'direct', label: 'Direct URL', icon: '↗' }, { id: 'local', label: 'Local file', icon: '↑' }]
const mode = ref('youtube'), url = ref(''), file = shallowRef(null), format = ref('mp4'), quality = ref('original')
const allowed = ref(false), busy = ref(false), stage = ref(''), progress = ref(0), error = ref(''), preview = ref(null), result = ref(null), dark = ref(false)
const maxBytes = 100 * 1024 * 1024
const youtubeAction = ref('download')
function normalizeSource() {
  if (mode.value === 'direct' && youtubeId(url.value)) mode.value = 'youtube'
}
function sourceChanged() { clearResult(); allowed.value = false; normalizeSource() }
const qualities = computed(() => mode.value === 'youtube' ? (format.value === 'mp3' ? [{value:'128',label:'128 kbps'},{value:'192',label:'192 kbps'},{value:'320',label:'320 kbps'}] : [{value:'720',label:'720p'},{value:'480',label:'480p'},{value:'360',label:'360p'}]) : format.value === 'mp4' ? [{ value:'original', label:'Original resolution' }, { value:'720', label:'Up to 720p' }, { value:'480', label:'Up to 480p' }] : [{value:'128',label:'128 kbps'},{value:'192',label:'192 kbps'},{value:'320',label:'320 kbps'}])
watch(qualities, options => { if (!options.some(q=>q.value===quality.value)) quality.value=options[0].value }, { immediate:true, flush:'sync' })
let ffmpeg = null
let controller = null
function clearResult() { if (result.value?.href?.startsWith('blob:')) URL.revokeObjectURL(result.value.href); result.value = null; error.value = ''; preview.value = null; stage.value = ''; progress.value = 0 }
function switchMode(id) { if (busy.value) return; clearResult(); mode.value = id; url.value = ''; file.value = null; allowed.value = false }
function selectFormat(f) { if (busy.value) return; clearResult(); format.value = f; quality.value = mode.value === 'youtube' ? (f==='mp4'?'720':'192') : (f === 'mp4' ? 'original' : '192') }
function pickFile(f) { if (busy.value) return; clearResult(); allowed.value = false; file.value = f || null }
async function paste() { try { url.value = await navigator.clipboard.readText(); sourceChanged() } catch { error.value = 'Clipboard not available. Paste with Ctrl+V.' } }
async function fetchMedia(u, signal) {
  const res = await fetch(u.href, { credentials:'omit', signal })
  if (!res.ok) throw new Error('Media server returned an error.')
  const type = res.headers.get('content-type') || ''
  if (!/^(audio\/|video\/|application\/octet-stream)/i.test(type)) throw new Error('The URL must point to a media file, not a webpage.')
  if (Number(res.headers.get('content-length')) > maxBytes) throw new Error('File exceeds the 100 MB limit.')
  if (!res.body) throw new Error('Media stream is unavailable.')
  const reader = res.body.getReader(), chunks = []; let total = 0
  try { while (true) { const { done, value } = await reader.read(); if (done) break; total += value.byteLength; if (total > maxBytes) { await reader.cancel(); throw new Error('File exceeds the 100 MB limit.') } chunks.push(value) } } finally { reader.releaseLock() }
  if (!total) throw new Error('The media file is empty.')
  return new Blob(chunks, { type })
}
async function submit() {
  if (busy.value) return; normalizeSource(); clearResult()
  if (mode.value === 'youtube' && youtubeAction.value === 'preview') {
    if (!youtubeId(url.value)) { error.value = 'Enter a valid YouTube video or Shorts URL.'; return }
    busy.value = true; stage.value = 'Looking up video…'
    try { preview.value = await $fetch('/api/youtube', { query:{url:url.value} }) } catch (e) { error.value = e.data?.statusMessage || 'Could not load the video preview.' } finally { busy.value = false; stage.value = '' }
    return
  }
  if (mode.value === 'youtube') {
    const id = youtubeId(url.value)
    if (!id) { error.value = 'Enter a valid YouTube video or Shorts URL.'; return }
    if (!allowed.value) { error.value = 'Confirm that downloading this video is authorized.'; return }
    busy.value = true; controller = new AbortController()
    const signal = controller.signal
    stage.value = 'Downloading and converting on your computer (please wait for processing)…'
    try {
      const res = await fetch('/api/download', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({id,format:format.value,quality:quality.value,authorized:true}), signal })
      if (!res.ok) {
        const data = await res.json().catch(()=>null)
        throw new Error(data?.statusMessage || data?.message || 'Download failed (HTTP '+res.status+').')
      }
      const type = format.value==='mp3'?'audio/mpeg':'video/mp4'
      if (!(res.headers.get('content-type')||'').startsWith(type)) throw new Error('Unexpected download response.')
      const total = Number(res.headers.get('content-length'))
      if (!Number.isSafeInteger(total) || total <= 0 || total > maxBytes || !res.body) throw new Error('Output is too large or unavailable.')
      stage.value = 'Receiving converted file (transfer progress)…'
      const reader=res.body.getReader(), chunks=[]; let received=0
      try {
        while(true) {
          const {done,value}=await reader.read()
          if(done)break
          received+=value.byteLength
          if(received>maxBytes){await reader.cancel();throw new Error('Output exceeds 100 MB.')}
          chunks.push(value)
          if(total>0)progress.value=Math.min(99,Math.round(received/total*100))
        }
      } finally {reader.releaseLock()}
      if(!received || (total > 0 && received !== total))throw new Error('Incomplete media transfer.')
      const blob=new Blob(chunks,{type})
      result.value={href:URL.createObjectURL(blob),name:'youtube-'+id+'.'+format.value,size:(blob.size/1048576).toFixed(2)}
      progress.value=100;stage.value='Ready to download'
    } catch (e) { error.value = signal.aborted ? 'Request cancelled.' : e.message || 'Local download failed.'; stage.value = '' }
    finally { controller = null; busy.value = false }
    return
  }
  if (!allowed.value) { error.value = 'Please confirm that you have permission to use this media.'; return }
  if (mode.value === 'local' && !file.value) { error.value = 'Choose a media file first.'; return }
  busy.value = true; controller = new AbortController(); const signal = controller.signal
  let active = null
  try {
    stage.value = 'Reading media…'; let blob, name
    if (mode.value === 'local') { blob = file.value; name = file.value.name } else { const u = directUrl(url.value); blob = await fetchMedia(u, signal); name = u.pathname.split('/').pop() || 'media' }
    if (!blob.size || blob.size > maxBytes) throw new Error('Choose a non-empty file smaller than 100 MB.')
    if (signal.aborted) throw new Error('Cancelled.')
    stage.value = 'Loading conversion engine (first run)…'
    const { FFmpeg } = await import('@ffmpeg/ffmpeg')
    if (signal.aborted) throw new Error('Cancelled.')
    active = new FFmpeg(); ffmpeg = active
    active.on('progress', ({progress:p}) => { progress.value = Math.max(0, Math.min(99, Math.round(p * 100))) })
    const base = new URL('/ffmpeg/', window.location.origin)
    await active.load({ coreURL: new URL('ffmpeg-core.js', base).href, wasmURL: new URL('ffmpeg-core.wasm', base).href })
    if (signal.aborted) throw new Error('Cancelled.')
    stage.value = 'Converting in your browser…'
    await active.writeFile('input', new Uint8Array(await blob.arrayBuffer()))
    const status = await active.exec(outputArgs(format.value, quality.value))
    if (status !== 0) throw new Error('Conversion failed. Check that the source contains the required video or audio track.')
    const bytes = await active.readFile('output.' + format.value)
    if (signal.aborted) throw new Error('Cancelled.')
    if (typeof bytes === 'string' || !bytes.length || bytes.length > maxBytes) throw new Error('Output is empty or exceeds 100 MB.')
    const output = new Blob([bytes.slice().buffer], {type:format.value === 'mp4' ? 'video/mp4' : 'audio/mpeg'})
    result.value = { href: URL.createObjectURL(output), name: (name.replace(/\.[^.]+$/, '').replace(/[^\w.-]/g,'_').slice(0,100) || 'media') + '.' + format.value, size: (output.size/1048576).toFixed(2) }
    progress.value = 100; stage.value = 'Ready to download'
  } catch (e) { error.value = signal.aborted ? 'Conversion cancelled.' : e.message === 'Failed to fetch' ? 'The media host may block browser access (CORS). Download the authorized file yourself and use Local file.' : (e.message || 'Conversion failed.'); stage.value = '' }
  finally { if (active) active.terminate(); ffmpeg = null; controller = null; busy.value = false }
}
function cancel() { controller?.abort(); ffmpeg?.terminate() }
onBeforeUnmount(() => { cancel(); if (result.value?.href?.startsWith('blob:')) URL.revokeObjectURL(result.value.href) })
</script>
<template>
  <div class="site" :class="{ dark }">
    <header class="nav"><a class="brand" href="/"><span class="brand-icon">↓</span>Clip<span>Drop</span></a><nav><a href="#how">How it works</a><a href="#faq">FAQ</a><button class="theme" :aria-label="dark ? 'Light theme' : 'Dark theme'" @click="dark=!dark">{{ dark ? '☀' : '☾' }}</button></nav></header>
    <main>
      <section class="hero"><div class="eyebrow"><i></i> FREE MEDIA TOOL</div><h1>Save what you love.<br><em>Listen anywhere.</em></h1><p>Preview YouTube links and save authorized media as MP4 or MP3. Local and direct media are converted in your browser.</p></section>
      <section class="tool" aria-label="Media converter">
        <div class="tabs" role="group" aria-label="Media source"><button v-for="tab in tabs" :key="tab.id" :class="{active:mode===tab.id}" :aria-pressed="mode===tab.id" :disabled="busy" @click="switchMode(tab.id)"><span>{{tab.icon}}</span> {{tab.label}}</button></div>
        <form @submit.prevent="submit">
          <label for="media-source" class="field-label">{{mode==='youtube' ? 'YouTube video link' : mode==='direct' ? 'Direct media URL' : 'Choose your media file'}}</label>
          <div v-if="mode!=='local'" class="url-field"><span class="link-icon">↗</span><input id="media-source" v-model="url" type="text" inputmode="url" :disabled="busy" :placeholder="mode==='youtube'?'https://www.youtube.com/watch?v=…':'https://example.com/video.mp4'" @input="sourceChanged"><button type="button" :disabled="busy" @click="paste">Paste</button></div>
          <label v-else class="drop" @dragover.prevent @drop.prevent="pickFile($event.dataTransfer.files[0])"><input id="media-source" type="file" accept="video/*,audio/*,.mkv,.avi,.webm,.m4a" :disabled="busy" @change="pickFile($event.target.files[0])"><span class="upload-icon">↑</span><strong>{{file ? file.name : 'Click to browse or drop your file'}}</strong><small>{{file ? (file.size/1048576).toFixed(2)+' MB' : 'Video or audio · Max 100 MB'}}</small></label>
          <div v-if="mode==='youtube'" class="tabs" style="margin:16px 0 0"><button type="button" :class="{active:youtubeAction==='download'}" :disabled="busy" @click="youtubeAction='download';clearResult()">Download</button><button type="button" :class="{active:youtubeAction==='preview'}" :disabled="busy" @click="youtubeAction='preview';clearResult()">Preview</button></div>
          <template v-if="mode!=='youtube' || youtubeAction==='download'">
            <label class="field-label">Output format</label><div class="formats"><button type="button" :class="{selected:format==='mp4'}" :aria-pressed="format==='mp4'" :disabled="busy" @click="selectFormat('mp4')"><span class="format-icon">▣</span><span><b>MP4 Video</b><small>Universal video format</small></span><i>✓</i></button><button type="button" :class="{selected:format==='mp3'}" :aria-pressed="format==='mp3'" :disabled="busy" @click="selectFormat('mp3')"><span class="format-icon">♫</span><span><b>MP3 Audio</b><small>Music and audio</small></span><i>✓</i></button></div>
            <label for="quality" class="field-label">{{format==='mp3'?'Audio bitrate':'Video quality'}}</label><select id="quality" v-model="quality" :disabled="busy" @change="clearResult"><option v-for="q in qualities" :key="q.value" :value="q.value">{{q.label}}</option></select>
            <label class="permission"><input v-model="allowed" type="checkbox" :disabled="busy"> I own this media or have permission to download and convert it.</label>
          </template>
          <button class="primary" :disabled="busy" type="submit">{{busy ? 'Processing…' : mode==='youtube' && youtubeAction==='preview' ? 'Find video' : (mode==='youtube'?'Download ':'Convert to ')+format.toUpperCase()}} <span>→</span></button>
          <p class="helper">{{mode==='youtube' ? (youtubeAction==='preview'?'Preview public YouTube videos.':'Only download authorized videos. Processing runs locally; no API credits required.') : 'Private processing · Your media is never uploaded to our server.'}}</p>
        </form>
        <div v-if="stage" class="status" role="status"><div>{{stage}} <span v-if="mode!=='youtube' || progress>0">{{progress}}%</span></div><progress v-if="mode!=='youtube' || youtubeAction==='download'" :value="mode==='youtube' && busy && progress===0 ? undefined : progress" max="100"></progress><button v-if="busy && (mode!=='youtube' || youtubeAction==='download')" class="secondary" @click="cancel">Cancel</button></div>
        <div v-if="error" class="error" role="alert">{{error}}</div>
        <article v-if="preview" class="preview"><img :src="preview.thumbnail" alt="Video thumbnail"><div><strong>{{preview.title}}</strong><p>{{preview.author}}</p><a :href="preview.watchUrl" target="_blank" rel="noopener noreferrer">Watch video ↗</a><a href="https://studio.youtube.com/" target="_blank" rel="noopener noreferrer">YouTube Studio ↗</a><button class="secondary" @click="switchMode('local')">Convert my downloaded file</button></div></article>
        <div v-if="result" class="download"><div><strong>{{result.name}}</strong><small>{{result.size ? result.size + (result.remote ? '' : ' MB') + ' · ' : ''}}{{result.quality ? result.quality + ' · ' : ''}}Ready</small></div><a :href="result.href" :download="result.remote ? undefined : result.name" :target="result.remote ? '_blank' : undefined" rel="noopener noreferrer">↓ Download</a></div>
      </section>
      <div class="trust"><span>✓ No sign-up</span><span>✓ Local conversion available</span><span>✓ Browser conversion free</span></div>
      <section id="how" class="how"><div class="section-title"><span>GET STARTED</span><h2>Three simple steps.</h2></div><div class="steps"><article><div>01</div><h3>Choose a source</h3><p>Preview a YouTube link or select an authorized media file.</p></article><article><div>02</div><h3>Pick your format</h3><p>Select MP4 or MP3 and the quality you need.</p></article><article><div>03</div><h3>Save your media</h3><p>Convert on your device and download the result.</p></article></div></section>
      <section id="faq" class="faq"><h2>Frequently asked questions</h2><details><summary>Can I download any YouTube video?</summary><p>You can submit any valid YouTube video URL unless the site operator configures an optional allowlist. Only download videos when YouTube and the relevant rights holders permit it. Availability depends on the source and local downloader. You can also download your own uploads through YouTube Studio and convert the file here.</p></details><details><summary>Why does a direct URL sometimes fail?</summary><p>The source must allow cross-origin browser access (CORS). If not, use a file you obtained with permission.</p></details><details><summary>Where are my files processed?</summary><p>Local and direct files are processed by FFmpeg WebAssembly in your browser. Authorized YouTube downloads are processed by the local Docker worker. Large or long videos can be slow on low-memory devices.</p></details></section>
    </main><footer><span>© 2026 ClipDrop</span><span>Independent media tool · Use media responsibly</span></footer>
  </div>
</template>
