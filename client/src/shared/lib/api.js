const CUSTOMER_KEY = 'loyaal.customer';

export const customerStore = {
  get() { try { return localStorage.getItem(CUSTOMER_KEY) || ''; } catch { return ''; } },
  set(token) { try { localStorage.setItem(CUSTOMER_KEY, token); } catch { /* private mode */ } },
  clear() { try { localStorage.removeItem(CUSTOMER_KEY); } catch { /* ignore */ } },
};

export class ApiError extends Error {
  constructor(code, status, data) { super(code); this.code = code; this.status = status; this.data = data; }
}

export async function api(path, { method = 'GET', body, customer = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (customer) { const ct = customerStore.get(); if (ct) headers['x-customer-token'] = ct; }
  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, credentials: 'same-origin', body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError('network', 0);
  }
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null;
  if (!res.ok) throw new ApiError(data?.error || 'generic', res.status, data);
  return data;
}

export const errorText = (t, err, vars) => {
  const code = err?.code || 'generic';
  const msg = t(`errors.${code}`, vars);
  return msg === `errors.${code}` ? t('errors.generic') : msg;
};
