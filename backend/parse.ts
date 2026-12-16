import { getDocument, VerbosityLevel } from "pdfjs-dist/legacy/build/pdf.mjs";
import { InputError, type Source } from "./analysis.js";
export async function parse(name: string, data: Buffer): Promise<Source> {
  const lines: Source["lines"] = [];
  const fail = (message: string): never => {
    throw new InputError(name + ": " + message);
  };
  let length = 0;
  function add(text: string, at: string) {
    length += text.length + 1;
    if (length > 50000) fail("Limit extracted text to 50,000 characters.");
    if (text.trim()) lines.push({ at, text: text.trim() });
  }
  if (/\.txt$/i.test(name)) {
    let text = "";
    try {
      text = new TextDecoder("utf8", { fatal: true }).decode(data);
    } catch {
      fail("Save as UTF-8 text.");
    }
    if (/[\x00-\x08\x0e-\x1f]/.test(text) || text.startsWith("%PDF-"))
      fail("Upload plain UTF-8 text.");
    text.split(/\r\n?|\n/).forEach((s, i) => add(s, "line " + (i + 1)));
  } else if (/\.pdf$/i.test(name)) {
    if (!data.subarray(0, 5).equals(Buffer.from("%PDF-")))
      fail("Invalid PDF. Export a new PDF.");
    const task = getDocument({
      data: new Uint8Array(data),
      verbosity: VerbosityLevel.ERRORS,
      disableFontFace: true,
      useSystemFonts: true,
    });
    try {
      const pdf = await task.promise;
      if (pdf.numPages > 30) fail("Limit PDF to 30 pages.");
      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        let line = "",
          y: number | undefined;
        const flush = () => {
          if (line) add(line, "page " + p);
          line = "";
        };
        for (const item of content.items) {
          if (!("str" in item)) continue;
          if (y !== undefined && Math.abs(y - item.transform[5]) > 3) flush();
          y = item.transform[5];
          line += item.str;
          if (line.length > 50000)
            fail("Limit extracted text to 50,000 characters.");
          if (item.hasEOL) flush();
        }
        flush();
        page.cleanup();
      }
    } catch (e) {
      if (e instanceof InputError) throw e;
      fail("Cannot read PDF. Export an unlocked PDF with selectable text.");
    } finally {
      await task.destroy();
    }
  } else fail("Unsupported format. Upload PDF or TXT.");
  if (!lines.length)
    fail("No readable text. Add text or run OCR on scanned pages.");
  return { name, lines };
}
