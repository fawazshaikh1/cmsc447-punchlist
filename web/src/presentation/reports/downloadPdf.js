/**
 * Hands a PDF to the browser to save, under its own name.
 *
 * The object URL is revoked after a moment rather than at once: Safari starts
 * the download asynchronously, and revoking first cancels it.
 *
 * @param {Uint8Array} bytes
 * @param {string} fileName
 */
export function downloadPdf(bytes, fileName) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
