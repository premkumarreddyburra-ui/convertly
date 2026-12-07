export const GROUPS = ['Image', 'PDF & Word', 'GIF', 'Video'];

export const TOOLS = [
  { id: 'compress-image', group: 'Image', icon: '🗜️', title: 'Compress image', desc: 'Reduce JPG, PNG, WEBP to under 20, 50, 100, 200 KB while keeping it sharp.', accept: 'image/*,.heic,.heif', multi: true, kind: 'image' },
  { id: 'resize-image', group: 'Image', icon: '↕️', title: 'Increase / reduce image size', desc: 'Pick Decrease or Increase, then a size: under 20/50/100 KB, or up to 200/500 KB, 1 MB.', accept: 'image/*,.heic,.heif', multi: true, kind: 'image' },
  { id: 'upscale-image', group: 'Image', icon: '🔍', title: 'Upscale image (HD)', desc: 'Enlarge 2×, 3× or 4× with sharp, high-quality detail.', accept: 'image/*,.heic,.heif', multi: true, kind: 'image' },
  { id: 'convert-image', group: 'Image', icon: '🔁', title: 'Convert image', desc: 'JPG ↔ PNG ↔ WEBP. Also reads HEIC (iPhone), AVIF, BMP, SVG and GIF.', accept: 'image/*,.heic,.heif', multi: true, kind: 'image' },
  { id: 'form-photo', group: 'Image', icon: '🪪', title: 'Photo & signature for forms', desc: 'Exact pixel size and KB range for exam and job forms. Crop, whiten background.', accept: 'image/*,.heic,.heif', kind: 'form' },
  { id: 'heic-to-jpg', group: 'Image', icon: '📱', title: 'HEIC to JPG', desc: 'Turn iPhone photos into JPGs that open everywhere.', accept: '.heic,.heif,image/heic,image/heif', multi: true, kind: 'image' },
  { id: 'compress-pdf', group: 'PDF & Word', icon: '📄', title: 'Compress PDF', desc: 'Reduce any PDF to under 50, 100, 200 KB or a custom size.', accept: 'application/pdf', kind: 'pdf-resize' },
  { id: 'resize-pdf', group: 'PDF & Word', icon: '↕️', title: 'Increase / reduce PDF size', desc: 'Pick Decrease or Increase, then the size you need.', accept: 'application/pdf', kind: 'pdf-resize' },
  { id: 'merge-pdf', group: 'PDF & Word', icon: '➕', title: 'Merge PDF', desc: 'Combine several PDFs into one, in the order you want.', accept: 'application/pdf', multi: true, kind: 'pdf-organize' },
  { id: 'split-pdf', group: 'PDF & Word', icon: '✂️', title: 'Split PDF', desc: 'Every page as its own PDF, or keep only the pages you need.', accept: 'application/pdf', kind: 'pdf-organize' },
  { id: 'organize-pdf', group: 'PDF & Word', icon: '🔄', title: 'Rotate & reorder PDF', desc: 'Rotate, reorder or delete pages. Text stays sharp.', accept: 'application/pdf', multi: true, kind: 'pdf-organize' },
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
