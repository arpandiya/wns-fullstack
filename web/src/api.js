const MAX_IMAGE = 5 * 1024 * 1024;
let onExpired = () => {};
export const setOnExpired = (fn) => { onExpired = fn; };

/** body may be a plain object (sent as JSON) or FormData (for image uploads). */
export async function api(path, { method = 'GET', body } = {}) {
  const isForm = body instanceof FormData;
  if (isForm) {
    for (const value of body.values()) {
      if (value instanceof File && value.size > MAX_IMAGE) throw new Error('Image must be 5 MB or smaller');
    }
  }
  const res = await fetch(`/api${path}`, {
    method,
    headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
    body: isForm ? body : body && JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = data?.error || `Request failed (${res.status}). Is the API server running?`;
    // Only an ended session logs you out, not e.g. a wrong current password
    if (res.status === 401 && message === 'Login required') onExpired();
    throw new Error(message);
  }
  return data;
}
