import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile, toBlobURL } from '@ffmpeg/util';
import { ext } from './util.js';

let ffmpegPromise = null;
let progressCb = null;
let logCb = null;

export function loadFFmpeg() {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      const ff = new FFmpeg();
      ff.on('progress', ({ progress }) => progressCb?.(Math.max(0, Math.min(1, progress))));
      ff.on('log', ({ message }) => logCb?.(message));
      const base = new URL('ffmpeg/', document.baseURI).href;
      await ff.load({
        coreURL: await toBlobURL(base + 'ffmpeg-core.js', 'text/javascript'),
        wasmURL: await toBlobURL(base + 'ffmpeg-core.wasm', 'application/wasm'),
      });
      return ff;
    })().catch((e) => { ffmpegPromise = null; throw e; });
  }
  return ffmpegPromise;
}

export function videoMeta(file) {
  return new Promise((res, rej) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => res({ duration: v.duration, width: v.videoWidth, height: v.videoHeight });
    v.onerror = () => rej(new Error('Your browser cannot read this video.'));
    v.src = URL.createObjectURL(file);
  });
}

export const VIDEO_FORMATS = {
  mp4: { label: 'MP4 (H.264)', mime: 'video/mp4', args: ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart'] },
  webm: { label: 'WEBM (VP8)', mime: 'video/webm', args: ['-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-c:a', 'libvorbis'] },
  mov: { label: 'MOV', mime: 'video/quicktime', args: ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac'] },
  mkv: { label: 'MKV', mime: 'video/x-matroska', args: ['-c:v', 'libx264', '-preset', 'veryfast', '-c:a', 'aac'] },
  avi: { label: 'AVI', mime: 'video/x-msvideo', args: ['-c:v', 'mpeg4', '-q:v', '4', '-c:a', 'mp3'] },
  mp3: { label: 'MP3 (audio only)', mime: 'audio/mpeg', args: ['-vn', '-c:a', 'libmp3lame', '-q:a', '2'], audio: true },
};

async function run(file, args, outName, mime, onProgress, onLog) {
  const ff = await loadFFmpeg();
  progressCb = onProgress; logCb = onLog;
  const inName = 'in.' + (ext(file.name) || 'mp4');
  await ff.writeFile(inName, await fetchFile(file));
  const code = await ff.exec(['-i', inName, ...args, outName]);
  if (code !== 0) throw new Error('Video processing failed. Try a different output format.');
  const data = await ff.readFile(outName);
  await ff.deleteFile(inName).catch(() => {});
  await ff.deleteFile(outName).catch(() => {});
  progressCb = null; logCb = null;
  return new Blob([data.buffer], { type: mime });
}

/**
 * Compress / convert / resize video.
 * opts: { format, targetBytes?, height?, quality: 'high'|'balanced'|'small', mute? }
 */
export async function processVideo(file, opts, onProgress, onLog) {
  const f = VIDEO_FORMATS[opts.format];
  const meta = await videoMeta(file).catch(() => ({ duration: 0 }));
  const args = [...f.args];
  if (!f.audio) {
    const vf = [];
    if (opts.height) vf.push(`scale=-2:${opts.height}:flags=lanczos`);
    if (vf.length) args.push('-vf', vf.join(','));
    if (opts.mute) args.push('-an');
    const encoder = args[args.indexOf('-c:v') + 1];
    if (opts.targetBytes && meta.duration > 0) {
      const audioK = opts.mute ? 0 : opts.targetBytes / meta.duration < 40000 ? 48 : 96;
      const totalK = (opts.targetBytes * 8 * 0.93) / meta.duration / 1000;
      const vK = Math.max(60, Math.round(totalK - audioK));
      args.push('-b:v', `${vK}k`, '-maxrate', `${Math.round(vK * 1.3)}k`, '-bufsize', `${vK * 2}k`);
      if (!opts.mute) args.push('-b:a', `${audioK}k`);
    } else if (encoder === 'libx264') {
      args.push('-crf', { high: '20', balanced: '24', small: '30' }[opts.quality || 'balanced']);
    } else if (encoder === 'libvpx') {
      args.push('-crf', { high: '10', balanced: '20', small: '35' }[opts.quality || 'balanced'], '-b:v', '2M');
    }
  }
  return run(file, args, 'out.' + opts.format, f.mime, onProgress, onLog);
}

export async function videoToGif(file, { start = 0, duration = 5, fps = 12, width = 480 }, onProgress, onLog) {
  const vf = `fps=${fps},scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5`;
  const ff = await loadFFmpeg();
  progressCb = onProgress; logCb = onLog;
  const inName = 'in.' + (ext(file.name) || 'mp4');
  await ff.writeFile(inName, await fetchFile(file));
  const code = await ff.exec(['-ss', String(start), '-t', String(duration), '-i', inName, '-vf', vf, '-loop', '0', 'out.gif']);
  if (code !== 0) throw new Error('Could not make a GIF from this video.');
  const data = await ff.readFile('out.gif');
  await ff.deleteFile(inName).catch(() => {});
  progressCb = null; logCb = null;
  return new Blob([data.buffer], { type: 'image/gif' });
}
