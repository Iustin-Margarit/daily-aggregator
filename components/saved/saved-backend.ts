import {
  addGuestClipping,
  createGuestFolder,
  deleteGuestFolder,
  getGuestClippings,
  patchGuestClipping,
  removeGuestClipping,
  renameGuestFolder,
  subscribeGuestClippings,
} from '@/lib/guest-clippings';
import { savedChanges, setSavedState, subscribeSavedState } from '@/lib/saved-state';
import { createClient } from '@/lib/supabase/client';
import type { SavedArticle, SavedFolder } from '@/lib/types';

type Failure = { message: string; code?: string } | null;
type Result = Promise<{ error: Failure }>;
type FolderResult = Promise<{ data: SavedFolder | null; error: Failure }>;

/**
 * Where the Saved page keeps its clippings: the reader's account (Supabase) or,
 * for a visitor without one, this browser (lib/guest-clippings.ts). The Saved
 * page works the same with either.
 */
export type SavedBackend = {
  kind: 'account' | 'browser';
  setRead: (articleId: string, isRead: boolean) => Result;
  setFolder: (articleId: string, folderId: string | null) => Result;
  remove: (articleId: string) => Result;
  restore: (article: SavedArticle) => Result;
  createFolder: (name: string) => FolderResult;
  renameFolder: (id: string, name: string) => FolderResult;
  deleteFolder: (id: string) => Result;
  /**
   * Tells the page when a story is saved or removed elsewhere (the quick-read sheet over it, another tab for a
   * visitor), with the change to make to its list. Returns the unsubscribe.
   */
  watch: (onChange: (change: (list: SavedArticle[]) => SavedArticle[]) => void) => () => void;
};

/** An account's list with the changes made in this tab since it was printed. */
function withChanges(list: SavedArticle[]): SavedArticle[] {
  const changes = savedChanges();
  const gone = new Set(changes.filter((c) => !c.saved).map((c) => c.id));
  const here = new Set(list.map((a) => a.article_id));
  const added = changes.flatMap((c) => (c.saved && c.copy && !here.has(c.id) ? [c.copy] : []));
  return added.length || list.some((a) => gone.has(a.article_id)) ? [...list.filter((a) => !gone.has(a.article_id)), ...added] : list;
}

export function accountBackend(userId: string): SavedBackend {
  const supabase = createClient();
  const row = (articleId: string) => ({ user_id: userId, article_id: articleId });
  const updateRow = async (articleId: string, patch: { is_read?: boolean; folder_id?: string | null }) =>
    supabase.from('saved_articles').update(patch).match(row(articleId));
  return {
    kind: 'account',
    setRead: (articleId, isRead) => updateRow(articleId, { is_read: isRead }),
    setFolder: (articleId, folderId) => updateRow(articleId, { folder_id: folderId }),
    // Said to the rest of the tab too: a card that was saved here a moment ago must not go on showing Saved.
    remove: async (articleId) => {
      const { error } = await supabase.from('saved_articles').delete().match(row(articleId));
      if (!error) setSavedState(articleId, false);
      return { error };
    },
    restore: async (a) => {
      const { error } = await supabase
        .from('saved_articles')
        .insert({ ...row(a.article_id), folder_id: a.folder_id, is_read: a.is_read, saved_at: a.saved_at });
      if (!error) setSavedState(a.article_id, true, a);
      return { error };
    },
    createFolder: async (name) => supabase.from('saved_folders').insert({ name, user_id: userId }).select('id, name').single(),
    renameFolder: async (id, name) => supabase.from('saved_folders').update({ name }).eq('id', id).select('id, name').single(),
    deleteFolder: async (id) => supabase.from('saved_folders').delete().eq('id', id),
    watch: (onChange) => subscribeSavedState(() => onChange(withChanges)),
  };
}

export function browserBackend(): SavedBackend {
  return {
    kind: 'browser',
    setRead: async (articleId, isRead) => patchGuestClipping(articleId, { is_read: isRead }),
    setFolder: async (articleId, folderId) => patchGuestClipping(articleId, { folder_id: folderId }),
    remove: async (articleId) => removeGuestClipping(articleId),
    restore: async (article) => addGuestClipping(article),
    createFolder: async (name) => createGuestFolder(name),
    renameFolder: async (id, name) => renameGuestFolder(id, name),
    deleteFolder: async (id) => deleteGuestFolder(id),
    // This browser's store is the list itself.
    watch: (onChange) => subscribeGuestClippings(() => onChange(() => getGuestClippings().articles)),
  };
}
