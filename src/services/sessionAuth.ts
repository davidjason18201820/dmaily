// Holds authenticated Bearer token (Firebase ID token or HMAC session token)
// and active workspace ID strictly in JS memory (never persisted to localStorage/sessionStorage).

let memoryBearerToken: string | null = null;
let memoryWorkspaceId: string | null = null;

export function setMemorySessionToken(token: string | null): void {
  memoryBearerToken = token && token.trim() ? token.trim() : null;
}

export function getMemorySessionToken(): string | null {
  return memoryBearerToken;
}

export function setMemoryWorkspaceId(workspaceId: string | null): void {
  memoryWorkspaceId = workspaceId && workspaceId.trim() ? workspaceId.trim() : null;
}

export function getMemoryWorkspaceId(): string | null {
  return memoryWorkspaceId;
}

export function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (memoryBearerToken) {
    headers.Authorization = `Bearer ${memoryBearerToken}`;
  }
  if (memoryWorkspaceId) {
    headers['X-Workspace-Id'] = memoryWorkspaceId;
  }
  return headers;
}

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function resolveApiUrl(path: string): string {
  if (!RAW_API_BASE || /^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${RAW_API_BASE}${normalized}`;
}

export function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const mergedHeaders = new Headers(init.headers ?? {});
  if (memoryBearerToken && !mergedHeaders.has('Authorization')) {
    mergedHeaders.set('Authorization', `Bearer ${memoryBearerToken}`);
  }
  if (memoryWorkspaceId && !mergedHeaders.has('X-Workspace-Id')) {
    mergedHeaders.set('X-Workspace-Id', memoryWorkspaceId);
  }
  const target = typeof input === 'string' ? resolveApiUrl(input) : input;
  return fetch(target, { credentials: 'include', ...init, headers: mergedHeaders });
}
