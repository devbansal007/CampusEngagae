const API_BASE_URL = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/$/, '');

// Kept strictly in JS memory (never localStorage/sessionStorage) for cross-origin Vercel -> Render auth
let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token && token.trim() ? token.trim() : null;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  if (API_BASE_URL && path.startsWith('/')) {
    return `${API_BASE_URL}${path}`;
  }
  return path;
}

export function resolveAssetUrl(src: string): string {
  if (!src) return src;
  if (API_BASE_URL && src.startsWith('/uploads/')) {
    return `${API_BASE_URL}${src}`;
  }
  return src;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    'X-Requested-With': 'CampusConnect',
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(inMemoryAuthToken ? { Authorization: `Bearer ${inMemoryAuthToken}` } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  const res = await fetch(resolveApiUrl(url), {
    ...options,
    credentials: 'include',
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(data?.message || `Request failed (${res.status})`, res.status);
  }

  return data as T;
}

export async function downloadAuthorizedFile(url: string, filename: string): Promise<void> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'CampusConnect',
    ...(inMemoryAuthToken ? { Authorization: `Bearer ${inMemoryAuthToken}` } : {}),
  };

  const res = await fetch(resolveApiUrl(url), {
    method: 'GET',
    credentials: 'include',
    headers,
  });

  if (!res.ok) {
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : null;
    throw new ApiError(data?.message || `Download failed (${res.status})`, res.status);
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
