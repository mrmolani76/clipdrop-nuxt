# ClipDrop — Nuxt 4 / Vue 3

Nuxt media preview and converter with Tunelio integration. No separate VPS is required for this path. Local and direct media conversion still uses FFmpeg WebAssembly.

## Local development
Node.js 22, then `npm install` and `npm run dev`.

## Vercel
Import the GitHub repo using the Nuxt preset and Node.js 22. Set the following **server-side** environment variables in Settings > Environment Variables, then redeploy:

- `NUXT_TUNELIO_API_KEY`: your private Tunelio API key. Never prefix with NUXT_PUBLIC or commit it.
- `NUXT_APPROVED_VIDEO_IDS` (optional): comma-separated video IDs to restrict downloads. Delete this variable or leave it empty to accept any valid video ID with the user's authorization confirmation. Only retrieve content when expressly authorized by YouTube and the relevant rights holders.

Preview and local conversion do not require a key. Remove the old NUXT_PUBLIC_DOWNLOAD_API_BASE if previously configured; it is no longer used. The legacy Docker worker folder is retained for reference, not called by this frontend.

## Download
Paste an authorized YouTube URL, choose MP4 (360/480/720p) or MP3 (provider bitrate), confirm authorization, create the link, and click Download. Actual resolution may be capped by the provider. The Vercel endpoint calls Tunelio /create, returning only validated signed-link metadata. The browser downloads from the provider; media bytes do not transit Vercel. Links expire and should not be shared. Each successful create uses 10 credits; preview uses public oEmbed instead of paid metadata. Do not repeatedly click to regenerate a link.

Provider docs: https://developers.tunelio.dev/docs/

The optional approval list and authorization checkbox are not user authentication. With no allowlist, anyone able to access the endpoint can consume API credits for arbitrary video IDs. Use Vercel deployment protection for private testing, and add authentication and persistent rate limits or spending caps before opening paid downloads to the public.

## Verification
Run `npm test`, `npm run build`, then test an approved video in both formats. This integration has not been tested against live provider credentials or a production build. No API key is included in source.
