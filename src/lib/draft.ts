/**
 * A request draft that came back with a magic link (backlog 1.5). The /auth page stores it; the request form on
 * the page the link returns to takes it once and pre-fills itself. Kept in sessionStorage: this tab only.
 */
const KEY = 'jc:request-draft';

export function storeRequestDraft(draftJson: string | null) {
  if (draftJson == null) return;
  try {
    sessionStorage.setItem(KEY, draftJson);
  } catch {
    /* storage unavailable: the user retypes */
  }
}

export function takeRequestDraft<T>(): T | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    sessionStorage.removeItem(KEY);
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
