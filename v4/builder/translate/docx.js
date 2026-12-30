// Just enough of Word's .docx format to write the document for the translation team and to read one that comes back.
// A .docx is a zip of XML files. No library: the zip is written uncompressed, and read with the browser's own inflate.
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (bytes) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  const record = (size, fields) => { const view = new DataView(new ArrayBuffer(size)); for (const [at, n, v] of fields) view[n === 4 ? "setUint32" : "setUint16"](at, v, true); return new Uint8Array(view.buffer); };
  for (const [name, text] of Object.entries(files)) {
    const path = encoder.encode(name);
    const data = encoder.encode(text);
    const crc = crc32(data);
    const local = record(30, [[0, 4, 0x04034b50], [4, 2, 20], [6, 2, 0x800], [12, 2, 0x21], [14, 4, crc], [18, 4, data.length], [22, 4, data.length], [26, 2, path.length]]);
    central.push(record(46, [[0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [8, 2, 0x800], [14, 2, 0x21], [16, 4, crc], [20, 4, data.length], [24, 4, data.length], [28, 2, path.length], [42, 4, offset]]), path);
    parts.push(local, path, data);
    offset += local.length + path.length + data.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0);
  const count = Object.keys(files).length;
  const all = [...parts, ...central, record(22, [[0, 4, 0x06054b50], [8, 2, count], [10, 2, count], [12, 4, size], [16, 4, offset]])];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  all.reduce((at, p) => (out.set(p, at), at + p.length), 0);
  return out;
}

export async function unzipFile(bytes, wanted) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip");
  let at = view.getUint32(end + 16, true);
  for (let i = 0; i < view.getUint16(end + 10, true); i++) {
    const nameLength = view.getUint16(at + 28, true);
    if (decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength)) === wanted) {
      const local = view.getUint32(at + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.subarray(start, start + view.getUint32(at + 20, true));
      if (view.getUint16(at + 10, true) === 0) return decoder.decode(data);
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  throw new Error(`${wanted} is missing`);
}

// ---- writing ---------------------------------------------------------------------------------------------------------------

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const ORANGE = "C55A11";
export const BLUE = "0070C0";
const run = ({ text, bold, italic, underline, color, size }) => {
  const look = `${bold ? "<w:b/>" : ""}${italic ? "<w:i/>" : ""}${color ? `<w:color w:val="${color}"/>` : ""}${size ? `<w:sz w:val="${size}"/>` : ""}${underline ? '<w:u w:val="single"/>' : ""}`;
  return `<w:r>${look ? `<w:rPr>${look}</w:rPr>` : ""}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
};
// content is a string, or a list of runs { text, bold, italic, underline, color, size }
export const paragraph = (content, { style, ...look } = {}) =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${[content].flat().map((c) => run(typeof c === "string" ? { text: c, ...look } : c)).join("")}</w:p>`;

// widths are in twentieths of a point. rows: [{ cells: [xml of paragraphs], header?, group? }]; a group row is an orange band across the table.
export function table(widths, rows) {
  const total = widths.reduce((a, b) => a + b, 0);
  const cell = (body, width, extra = "") => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${extra}</w:tcPr>${body || "<w:p/>"}</w:tc>`;
  const shade = '<w:shd w:val="clear" w:color="auto" w:fill="E7E9EE"/>';
  const border = ["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="single" w:sz="4" w:color="808080"/>`).join("");
  const body = rows.map((r) => {
    if (r.group) return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(paragraph(r.group, { bold: true, color: "FFFFFF" }), total, `<w:gridSpan w:val="${widths.length}"/><w:shd w:val="clear" w:color="auto" w:fill="${ORANGE}"/>`)}</w:tr>`;
    return `<w:tr><w:trPr><w:cantSplit/>${r.header ? "<w:tblHeader/>" : ""}</w:trPr>${r.cells.map((c, i) => cell(c, widths[i], r.header ? shade : "")).join("")}</w:tr>`;
  }).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${body}</w:tbl>`;
}

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
export function docx(body) {
  const style = (id, name, size) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:pPr><w:spacing w:before="160" w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`;
  return zip({
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "word/styles.xml": `<?xml version="1.0" encoding="UTF-8"?><w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="20"/></w:rPr></w:rPrDefault></w:docDefaults>${style("Title", "Title", 32)}${style("Heading1", "heading 1", 26)}</w:styles>`,
    // A4, landscape
    "word/document.xml": `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${W}"><w:body>${body}<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  });
}

// ---- reading ---------------------------------------------------------------------------------------------------------------

const unescape = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ({ lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" })[e] ?? all));

// How a run of text looks, from its properties: what a translator's formatting tells us when the numbered tags are gone.
const isBlue = (hex) => {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return b > 90 && b > r + 40 && b >= g;
};

// What the document holds: { tables: [rows of cells], paragraphs: [text outside tables] }. A cell's paragraphs are joined with "\n".
// `looks` and `paragraphLooks` hold, in the same shape, the stretches of each that are bold, italic or a link:
// [{ start, end, kind: "bold" | "italic" | "link" }]. Tracked changes are read as accepted: deleted and moved-away text is not kept.
export function readDocumentXml(source) {
  const tables = [];
  const looks = [];
  const paragraphs = [];
  const paragraphLooks = [];
  const open = []; // tables being read, innermost last
  let p = null; // the paragraph being read: { text, spans }
  let properties = false; // inside a run's properties
  let look = {};
  let hyperlink = 0;
  let inText = false;
  let skip = 0;
  const on = (attrs) => !/w:val="(0|false|none|off)"/.test(attrs);
  // joins paragraphs with "\n", trimmed, keeping the stretches in place
  const join = (list) => {
    let text = "";
    const spans = [];
    list.forEach((x, i) => {
      if (i) text += "\n";
      for (const s of x.spans) spans.push({ ...s, start: s.start + text.length, end: s.end + text.length });
      text += x.text;
    });
    const lead = text.length - text.trimStart().length;
    return { text: text.trim(), spans: spans.map((s) => ({ ...s, start: s.start - lead, end: s.end - lead })) };
  };
  const add = (value) => {
    const start = p.text.length;
    p.text += value;
    for (const kind of ["bold", "italic", "link"]) {
      if (!(look[kind] || (kind === "link" && hyperlink))) continue;
      const before = p.spans.findLast((s) => s.kind === kind);
      if (before?.end === start) before.end = p.text.length;
      else p.spans.push({ start, end: p.text.length, kind });
    }
  };
  for (const m of source.matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g)) {
    if (m[5] !== undefined) { if (inText && !skip && p) add(unescape(m[5])); continue; }
    const [, closing, name, attrs, selfClosing] = m;
    if (name === "w:del" || name === "w:moveFrom" || name === "mc:Fallback") { if (!selfClosing) skip += closing ? -1 : 1; continue; }
    if (skip) continue;
    const table = open[open.length - 1];
    if (name === "w:tbl") { if (closing) { const done = open.pop(); tables.push(done.rows); looks.push(done.looks); } else if (!selfClosing) open.push({ rows: [], looks: [], row: null, rowLooks: null, cell: null }); }
    else if (name === "w:tr") { if (closing) { table.rows.push(table.row); table.looks.push(table.rowLooks); } else if (!selfClosing) { table.row = []; table.rowLooks = []; } }
    else if (name === "w:tc") { if (closing) { const c = join(table.cell); table.row.push(c.text); table.rowLooks.push(c.spans); } else if (!selfClosing) table.cell = []; }
    else if (name === "w:p") {
      if (selfClosing) continue;
      if (!closing) p = { text: "", spans: [] };
      else { if (table?.cell) table.cell.push(p); else if (p.text.trim()) { const c = join([p]); paragraphs.push(c.text); paragraphLooks.push(c.spans); } p = null; }
    }
    else if (name === "w:r") { if (!closing) look = {}; }
    else if (name === "w:rPr") properties = !closing && !selfClosing;
    else if (name === "w:hyperlink") { if (!selfClosing) hyperlink += closing ? -1 : 1; }
    else if (properties && name === "w:b") look.bold = on(attrs);
    else if (properties && name === "w:i") look.italic = on(attrs);
    else if (properties && name === "w:color") look.link ||= isBlue(/w:val="([0-9a-fA-F]{6})"/.exec(attrs)?.[1] ?? "000000");
    else if (properties && name === "w:rStyle") { if (/w:val="Hyperlink"/i.test(attrs)) look.link = true; if (/w:val="Strong"/i.test(attrs)) look.bold = true; }
    else if (name === "w:t") inText = !closing && !selfClosing;
    else if ((name === "w:br" || name === "w:tab" || name === "w:cr") && !closing && !properties && p) add(" ");
    else if (name === "w:noBreakHyphen" && p) add("-");
  }
  return { tables, paragraphs, looks, paragraphLooks };
}

export const readDocx = async (bytes) => readDocumentXml(await unzipFile(bytes, "word/document.xml"));
