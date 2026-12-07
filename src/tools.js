export const GROUPS = ['Image', 'PDF & Word', 'GIF', 'Video'];

export const TOOLS = [
  { id: 'compress-image', group: 'Image', icon: '🗜️', title: 'Compress image', desc: 'Shrink JPG, PNG, WEBP to under 20, 50, 100, 200 KB while keeping it sharp.', accept: 'image/*', multi: true, kind: 'image' },
  { id: 'resize-image', group: 'Image', icon: '📐', title: 'Resize image', desc: 'Make images bigger or smaller, by KB or by pixels. Up to 2×–4× upscaling.', accept: 'image/*', multi: true, kind: 'image' },
  { id: 'convert-image', group: 'Image', icon: '🔁', title: 'Convert image', desc: 'JPG ↔ PNG ↔ WEBP. Also reads AVIF, BMP, SVG and GIF.', accept: 'image/*', multi: true, kind: 'image' },
  { id: 'compress-pdf', group: 'PDF & Word', icon: '📄', title: 'Compress PDF', desc: 'Get any PDF under 50, 100, 200 KB or a custom size. Or enlarge it.', accept: 'application/pdf', kind: 'pdf-resize' },
  { id: 'pdf-to-jpg', group: 'PDF & Word', icon: '🖼️', title: 'PDF to JPG', desc: 'Every page as a crisp JPG or PNG, zipped.', accept: 'application/pdf', kind: 'pdf-to-img' },
  { id: 'jpg-to-pdf', group: 'PDF & Word', icon: '📑', title: 'JPG to PDF', desc: 'Combine photos and scans into one PDF.', accept: 'image/*', multi: true, kind: 'img-to-pdf' },
  { id: 'pdf-to-word', group: 'PDF & Word', icon: '📝', title: 'PDF to Word', desc: 'Editable .docx, or keep the exact look.', accept: 'application/pdf', kind: 'pdf-to-word' },
  { id: 'word-to-pdf', group: 'PDF & Word', icon: '📘', title: 'Word to PDF', desc: 'Turn .docx files into clean A4 PDFs.', accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'word-to-pdf' },
  { id: 'image-to-gif', group: 'GIF', icon: '🎞️', title: 'Image to GIF', desc: 'One image or a sequence into an animated GIF.', accept: 'image/*', multi: true, kind: 'img-to-gif' },
  { id: 'gif-to-image', group: 'GIF', icon: '🧩', title: 'GIF to image', desc: 'Grab the first frame or every frame as PNG/JPG.', accept: 'image/gif', kind: 'gif-to-img' },
  { id: 'video-to-gif', group: 'GIF', icon: '🎬', title: 'Video to GIF', desc: 'Pick a clip, set FPS and width, get a smooth GIF.', accept: 'video/*', kind: 'video-to-gif' },
  { id: 'compress-video', group: 'Video', icon: '📦', title: 'Compress video', desc: 'Fit videos under 10 MB, 25 MB or any size you choose.', accept: 'video/*', kind: 'video' },
  { id: 'convert-video', group: 'Video', icon: '🎥', title: 'Convert video', desc: 'MP4, WEBM, MOV, MKV, AVI, or extract MP3 audio.', accept: 'video/*', kind: 'video' },
];
