export class ApiError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

/** Gọi backend qua /api (Next.js rewrite). 401 → chuyển về trang đăng nhập. */
export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('/auth/')) {
    window.location.href = '/login';
  }
  if (!res.ok) throw new ApiError(res.status, json.message ?? `Lỗi ${res.status}`, json.errors);
  return json.data;
}
