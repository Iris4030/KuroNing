/** Visible DOM diagnostics for the local review, removed from production builds. */
if (import.meta.env.DEV) {
  window.addEventListener('error', event => {
    const detail = {message: event.message, source: event.filename, line: event.lineno,
      stack: event.error instanceof Error ? event.error.stack : String(event.error ?? '')};
    document.documentElement.dataset.previewError = JSON.stringify(detail);
  });
}
export {};
