export async function extractPdf(file: File) {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  try {
    if (doc.numPages > 300) throw new Error("Split PDFs longer than 300 pages before uploading.");
    const pages = [];
    for (let page = 1; page <= doc.numPages; page++) {
      const content = await (await doc.getPage(page)).getTextContent();
      pages.push({ page, text: content.items.map((item) => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("") });
    }
    if (!pages.some((page) => page.text.trim().length > 12)) throw new Error("No readable text found. Scanned PDFs need OCR before upload.");
    return pages;
  } finally { await task.destroy(); }
}