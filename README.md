# ClipDrop — local Docker edition
Nuxt 4 / Vue 3 frontend and a private Node.js download worker using yt-dlp and FFmpeg. No Tunelio, paid API, API key, database, VPS or Vercel deployment is required.

## Run on Ubuntu
Install Docker Engine and the Compose plugin, then from this repository:
```bash
docker compose up -d --build
docker compose ps
```
Open http://localhost:3000 (or http://127.0.0.1:3000). The first build installs dependencies and requires internet access. For downloads, internet access is still required.

Paste an authorized YouTube video URL, choose MP4 (360p, 480p, 720p) or MP3 (128/192/320 kbps), confirm permission, and click the main download button. Once conversion and transfer finish, click the resulting Download link to save the file. Local file and direct URL conversion remain available.

## Architecture and limits
Browser -> local Nuxt API -> private Docker worker -> yt-dlp / FFmpeg -> streamed file -> browser.
Only port 3000 is bound to 127.0.0.1; worker port 8080 is not published. The Nuxt download endpoint also checks the local Host and Origin. Do not expose this configuration to the internet; it is intended for personal local use. The worker is implemented with Node's built-in HTTP server, not Express.

No video ID configuration is required by default; an optional APPROVED_VIDEO_IDS comma-separated allowlist in a local .env restricts it. Only retrieve content when YouTube and the rights holders authorize downloading. This does not bypass DRM, login, or access controls. Source restrictions and format availability may prevent downloads.

One concurrent job, five-second cooldown, maximum source duration 10 minutes, 100 MiB output cap, 180-second worker timeout, temporary 350 MiB filesystem. Temporary output is removed after the response. Browser saves the final file to the selected download location. The selected video resolution is an upper bound; actual quality depends on the source. Update the worker image if the upstream downloader changes.

## Logs and stop
```bash
docker compose logs -f web download
docker compose down
docker compose build --no-cache download
docker compose up -d
```

## Verification
`npm test` runs URL, output argument, and worker validation tests. Build and run Docker Compose to test a short authorized source in both formats. The actual Docker build and live media download were not verified in the editing environment. The old Vercel configuration remains usable for preview and browser conversion, but the local download endpoint is disabled there without a local worker. Do not publish the local worker.
