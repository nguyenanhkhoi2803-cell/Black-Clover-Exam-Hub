export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const isFormData = options.body instanceof FormData;
  if (options.body && !isFormData && typeof options.body !== 'string') {
    headers.set('Content-Type', 'application/json');
    options = { ...options, body: JSON.stringify(options.body) };
  }
  const response = await fetch(`/api${path}`, { credentials: 'include', ...options, headers });
  const contentType = response.headers.get('content-type') || '';
  if (!response.ok) {
    const payload = contentType.includes('application/json') ? await response.json().catch(() => ({})) : {};
    throw new Error(payload.error || `Yêu cầu thất bại (${response.status}).`);
  }
  if (options.raw) return response;
  return contentType.includes('application/json') ? response.json() : response;
}

export async function downloadFile(path, filename) {
  const response = await api(path, { raw: true });
  const blob = await response.blob();
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}
