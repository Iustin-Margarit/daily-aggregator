import type { SavedArticle } from '@/lib/types';

/*
 * Whether a signed-in reader has saved a story, as last changed in this tab: the card, the
 * quick-read sheet and the "s" key (components/site/keyboard-reading.tsx) all read and write it,
 * so saving in one place shows in the others at once. A story nobody touched in this tab shows
 * what the server sent (`is_saved`). Visitors' saved stories have their own store
 * (lib/guest-clippings.ts).
 */

const saved = new Map<string, boolean>();
/** The saved stories themselves, for the Saved page underneath an open sheet (components/saved/saved-backend.ts). */
const copies = new Map<string, SavedArticle>();
const listeners = new Set<() => void>();

export function subscribeSavedState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The saved state set in this tab, or undefined (then the server's copy holds). */
export function savedState(articleId: string): boolean | undefined {
  return saved.get(articleId);
}

/** The saved states set in this tab, and the story itself where it was just saved. */
export function savedChanges(): { id: string; saved: boolean; copy?: SavedArticle }[] {
  return [...saved].map(([id, value]) => ({ id, saved: value, copy: copies.get(id) }));
}

export function setSavedState(articleId: string, value: boolean, copy?: SavedArticle) {
  if (saved.get(articleId) === value && (!copy || copies.has(articleId))) return;
  saved.set(articleId, value);
  if (value && copy) copies.set(articleId, copy);
  if (!value) copies.delete(articleId);
  listeners.forEach((listener) => listener());
}
