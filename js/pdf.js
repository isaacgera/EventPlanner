// Minimal PDF writer: one A4 page per canvas, each embedded as a JPEG.
// No libraries. Text in the PDF is part of the image (not selectable).

const A4_W = 595.28; // points
const A4_H = 841.89;

const enc = new TextEncoder();

function canvasToJpeg(canvas, quality = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) { reject(new Error("Could not encode the page image.")); return; }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, "image/jpeg", quality);
  });
}

/** PDF text string as UTF-16BE hex, so any title is safe. */
function pdfText(s) {
  let hex = "FEFF";
  for (const ch of String(s)) {
    const cp = ch.codePointAt(0);
    if (cp > 0xffff) {
      const v = cp - 0x10000;
      hex += (0xd800 + (v >> 10)).toString(16).padStart(4, "0") + (0xdc00 + (v & 0x3ff)).toString(16).padStart(4, "0");
    } else hex += cp.toString(16).padStart(4, "0");
  }
  return `<${hex}>`;
}

/**
 * @param {HTMLCanvasElement[]} canvases pages in order (A4 ratio)
 * @returns {Promise<Blob>} application/pdf
 */
export async function canvasesToPdf(canvases, title = "Document") {
  const jpegs = [];
  for (const c of canvases) jpegs.push({ bytes: await canvasToJpeg(c), w: c.width, h: c.height });

  const chunks = [];
  const offsets = [];
  let len = 0;
  const push = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; chunks.push(b); len += b.length; };
  const begin = (n) => { offsets[n] = len; push(`${n} 0 obj\n`); };

  const n = jpegs.length;
  const infoObj = 3 + n * 3;
  push(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // %PDF-1.4 + binary marker

  begin(1); push("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  const kids = jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  begin(2); push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>\nendobj\n`);

  jpegs.forEach((img, i) => {
    const page = 3 + i * 3, content = page + 1, image = page + 2;
    begin(page);
    push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${content} 0 R >>\nendobj\n`);
    const draw = `q ${A4_W} 0 0 ${A4_H} 0 0 cm /Im0 Do Q`;
    begin(content);
    push(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream\nendobj\n`);
    begin(image);
    push(`<< /Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.bytes.length} >>\nstream\n`);
    push(img.bytes);
    push("\nendstream\nendobj\n");
  });

  begin(infoObj);
  push(`<< /Title ${pdfText(title)} /Producer ${pdfText("Event Planner")} >>\nendobj\n`);

  const xref = len;
  const total = infoObj + 1;
  let table = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) table += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  push(table);
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info ${infoObj} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  return new Blob(chunks, { type: "application/pdf" });
}
