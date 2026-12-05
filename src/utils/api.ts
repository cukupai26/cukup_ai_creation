/**
 * Safe fetch wrapper that handles network/timeout failures, validates response content-type,
 * and safely parses JSON, preventing unhandled `TypeError: Failed to fetch` or
 * `SyntaxError: Unexpected token '<', "<!doctype "...` errors.
 */
export async function safeFetchJson<T = any>(
  url: string,
  options?: RequestInit,
  fallbackErrorMsg = 'Respons server tidak valid (bukan JSON).',
  timeoutMs = 30000
): Promise<T> {
  const controller = !options?.signal ? new AbortController() : null;
  const timeoutId = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null;

  let res: Response;
  try {
    res = await fetch(url, {
      ...options,
      signal: options?.signal ?? controller?.signal,
    });
  } catch (err: any) {
    if (timeoutId) clearTimeout(timeoutId);
    if (err?.name === 'AbortError') {
      throw new Error(fallbackErrorMsg);
    }
    throw new Error(fallbackErrorMsg);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }

  const rawText = await res.text();
  const contentType = res.headers.get('content-type') || '';

  const trimmed = rawText.trim();
  const looksLikeHtml =
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<');

  if (
    looksLikeHtml ||
    (!contentType.includes('application/json') &&
      !trimmed.startsWith('{') &&
      !trimmed.startsWith('['))
  ) {
    throw new Error(fallbackErrorMsg);
  }

  let parsed: any;
  try {
    parsed = trimmed ? JSON.parse(trimmed) : {};
  } catch {
    throw new Error(fallbackErrorMsg);
  }

  if (!res.ok) {
    throw new Error(parsed?.error || fallbackErrorMsg);
  }

  return parsed as T;
}
