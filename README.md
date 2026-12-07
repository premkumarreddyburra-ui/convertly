# Convertly (prototype)

Compress, convert and resize images, PDFs, Word files, GIFs and videos, with exact size targets
(under 50 / 100 / 200 KB, or up to 2×, 5×, 10× larger), a before/after slider, three themes
(Glassy, Light, Dark) and Sign in / Sign up in the top right.

## Run it

```bash
npm install        # also copies the ffmpeg.wasm video engine into public/ffmpeg
npm run dev        # open the printed http://localhost:5173 link
npm run build      # production build in dist/ (host on any static host: Vercel, Netlify, Cloudflare Pages)
```

## Stack and why

| Part | Choice | Why |
|---|---|---|
| UI | React 19 + Vite | Fast, standard, easy to grow into a product |
| Images | Canvas + quality/size search | Hits a byte target while keeping full resolution as long as quality stays ≥ 50% |
| PDF | pdf.js (render/read) + jsPDF (write) | Mature, runs in the browser |
| Word | mammoth (docx → HTML), docx (write .docx), html2pdf | No server needed |
| GIF | gifenc (encode), gifuct-js (decode) | Small and fast |
| Video | ffmpeg.wasm 0.12 (single-thread core) | Real H.264/VP8/AAC/MP3 encoding, palette-optimised GIFs |

Everything runs **in the visitor's browser**: files are never uploaded, hosting is free/static, and there are no server costs.

## Tools (13)

- **Image**: Compress image · Resize image (by KB or by %, up to 4×) · Convert image (JPG/PNG/WEBP); batch + ZIP
- **PDF & Word**: Compress PDF (to target KB, or enlarge) · PDF → JPG/PNG · JPG → PDF · PDF → Word (editable text, or exact look) · Word → PDF
- **GIF**: Image(s) → GIF · GIF → image (first frame or all frames) · Video → GIF
- **Video**: Compress video (target MB, resolution, quality) · Convert video (MP4, WEBM, MOV, MKV, AVI, MP3)

## How sizing works

- **Reduce**: binary-search JPEG/WEBP quality at full resolution; only scales dimensions down if quality would drop below 50%.
- **Increase**: max quality, then upscales dimensions (high-quality resampling) to approach the target; for JPG an optional
  "hit the exact size" pads metadata so forms that demand a minimum KB accept it.
- **PDF to target**: re-renders pages and searches render resolution + JPEG quality. (Text becomes an image in this mode.)
- **Video to target**: computes the bitrate from duration (`target × 8 / seconds − audio`) and encodes with a capped rate.

## Prototype limitations (to fix before launch)

- **Sign in / Sign up is a local demo** (stored in this browser). Swap in Supabase Auth, Firebase Auth or Clerk.
- **PDF → Word** gives clean editable text (headings + paragraphs) but drops images/tables; "Exact look" keeps pages as images.
  For Word-quality fidelity, add a small server using LibreOffice or a conversion API.
- **Word → PDF** handles text, headings, images and simple tables; complex layouts need the same server route.
- **Video** runs in the browser, so large files (> ~300 MB) are slow. A server/worker queue with native ffmpeg fixes that.
- HEIC (iPhone photos) isn't decoded yet outside Safari: add `heic2any`.
