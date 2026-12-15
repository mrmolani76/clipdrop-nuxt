import { join } from 'node:path';
const fail=(status,message)=>{const e=Error(message);e.status=status;throw e};
export function validateRequest(data,approved){
  if(!data||typeof data!=='object'||typeof data.id!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(data.id))fail(400,'Invalid video ID.');
  if(data.authorized!==true)fail(400,'Authorization confirmation required.');
  if(approved.size && !approved.has(data.id))fail(403,'This video is not approved for downloading on this server.');
  const options={mp3:['128','192','320'],mp4:['original','720','480','360']};
  if(!Object.hasOwn(options,data.format)||!options[data.format].includes(data.quality))fail(400,'Invalid format or quality.');
  return {id:data.id,format:data.format,quality:data.quality};
}
export function downloadArgs({id,format,quality},dir){
  const args=['--ignore-config','--no-playlist','--no-cache-dir','--no-progress','--no-warnings','--no-overwrites','--max-filesize','100M','--match-filter','duration <= 600 & !is_live','--socket-timeout','15','--retries','1','--fragment-retries','1','--js-runtimes','node','-o',join(dir,'media.%(ext)s')];
  if(format==='mp3')args.push('-f','bestaudio[acodec!=none]','-x','--audio-format','mp3','--audio-quality',quality+'K');
  else{
    const limit=quality==='original'?'':'[height<='+quality+']';
    args.push('-f','bv[vcodec^=avc1]'+limit+'+ba[ext=m4a]/b[ext=mp4][vcodec^=avc1]'+limit,'--merge-output-format','mp4','--remux-video','mp4');
  }
  return [...args,'--','https://www.youtube.com/watch?v='+id];
}
