export function youtubeId(value) {
  try {
    const u = new URL(value.trim());
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) return null;
    const host = u.hostname.toLowerCase();
    const parts = u.pathname.split('/').filter(Boolean);
    let id;
    if (host === 'youtu.be') id = parts[0];
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
      if (u.pathname === '/watch') id = u.searchParams.get('v');
      else if (['shorts', 'live', 'embed'].includes(parts[0])) id = parts[1];
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null;
  } catch { return null; }
}
export function directUrl(value) {
  let u;
  try { u = new URL(value.trim()); } catch { throw new Error('Enter a valid HTTPS media URL.'); }
  if (u.protocol !== 'https:' || u.username || u.password) throw new Error('Enter a valid HTTPS media URL.');
  if (/(^|\.)(youtube\.com|youtu\.be|googlevideo\.com|youtube-nocookie\.com)$/i.test(u.hostname)) throw new Error('Use the YouTube preview tab for YouTube links.');
  return u;
}
export function outputArgs(format, quality) {
  if (format === 'mp3' && ['128', '192', '320'].includes(quality)) return ['-i', 'input', '-vn', '-c:a', 'libmp3lame', '-b:a', quality + 'k', 'output.mp3'];
  if (format === 'mp4' && ['original', '720', '480'].includes(quality)) {
    const scale = quality === 'original' ? [] : ['-vf', `scale=-2:trunc(min(ih\\,${quality})/2)*2`];
    return ['-i', 'input', '-map', '0:v:0', '-map', '0:a:0?', ...scale, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '23', '-c:a', 'aac', '-movflags', '+faststart', 'output.mp4'];
  }
  throw new Error('Invalid output settings.');
}
