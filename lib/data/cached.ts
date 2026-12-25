import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { unstable_cache } from 'next/cache';
import type { Database } from '@/lib/database.types';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/env';
import { feedRpcArgs } from '@/lib/feed';
import { FRONT_PAGE_ARGS, type FrontRow } from '@/lib/front-page';
import type { AlsoReported, Category, FeedArticle, FeedFilters } from '@/lib/types';

/*
 * What every visitor sees alike, kept by Next.js between requests so a page does not ask the
 * database again each time:
 * - the sections and the newspapers (an hour; the Newsroom clears them on every change);
 * - the front page and the first pages of the lists of a visitor without mutes (an hour; every
 *   news fetch clears them, so new stories show at once).
 * Read with the anonymous key and no cookies: nothing here may depend on who is reading. Anything
 * personal (an account's hidden stories and mutes, a visitor's mutes) is read live instead.
 * Failures are never kept by Next.js. While the database does not answer, stories are printed from the last good
 * copy this server has (lastGood), and it is asked again only after REST_MS: asking a struggling database the same
 * question on every visit is what kept it down in December 2026.
 */

/** Cleared when the Newsroom changes a section or a newspaper (app/actions/admin.ts). */
export const LISTS_TAG = 'paper-lists';
/** Cleared at the end of every news fetch (lib/ingestion/auto-refresh.ts, the cron route, "Fetch now"). */
export const STORIES_TAG = 'paper-stories';

/** How long stories are kept if no news fetch clears them first. */
const STORIES_KEPT = 3600;
/** After a failure, how long before the database is asked again. */
const REST_MS = 30_000;
/** Entries remembered by lastGood; the oldest goes first. */
const REMEMBERED = 40;

const remembered = new Map<string, unknown>();
const restUntil = new Map<string, number>();

/** `load`, or the last good answer to the same question while the database does not answer. */
async function lastGood<T>(key: string, load: () => Promise<T>): Promise<T> {
  const resting = (restUntil.get(key) ?? 0) > Date.now();
  if (!resting) {
    try {
      const value = await load();
      remembered.delete(key);
      remembered.set(key, value);
      if (remembered.size > REMEMBERED) remembered.delete(remembered.keys().next().value as string);
      restUntil.delete(key);
      return value;
    } catch (error) {
      console.error('[cached]', error instanceof Error ? error.message : error);
      if (restUntil.size > 500) restUntil.clear();
      restUntil.set(key, Date.now() + REST_MS);
    }
  }
  if (remembered.has(key)) return remembered.get(key) as T;
  throw new Error('The database did not answer');
}

function anonClient() {
  return createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}

export type Paper = { id: string; name: string; category_id: string; website_url: string | null; description: string | null };

/** The newspapers as the ribbon's Papers ticket lists them: only what it prints, to keep the page small. */
export function ribbonPapers(papers: Paper[] | null): { id: string; name: string; category_id: string }[] {
  return (papers ?? []).map(({ id, name, category_id }) => ({ id, name, category_id }));
}

export const getSections = unstable_cache(
  async (): Promise<Category[]> => {
    const { data, error } = await anonClient().from('categories').select('id, name, sort_order').order('sort_order').order('name');
    if (error) throw new Error(`Could not load the sections: ${error.message}`);
    return data ?? [];
  },
  ['sections'],
  { tags: [LISTS_TAG], revalidate: 3600 },
);

export const getPapers = unstable_cache(
  async (): Promise<Paper[]> => {
    const { data, error } = await anonClient().from('sources').select('id, name, category_id, website_url, description').eq('is_enabled', true).order('name');
    if (error) throw new Error(`Could not load the newspapers: ${error.message}`);
    return data ?? [];
  },
  ['papers'],
  { tags: [LISTS_TAG], revalidate: 3600 },
);

/** The other papers' versions of the lead, for a visitor without mutes (with the front page below). */
export const getPlainAlsoReported = unstable_cache(
  async (articleId: string, limit: number): Promise<AlsoReported[]> => {
    const { data, error } = await anonClient().rpc('get_also_reported', { p_article_id: articleId, p_limit: limit });
    if (error) throw new Error(`Could not load also reported by: ${error.message}`);
    return (data ?? []) as AlsoReported[];
  },
  ['front-also-reported'],
  { tags: [STORIES_TAG], revalidate: STORIES_KEPT },
);

/** The front page for a visitor without mutes (every section). */
const loadPlainFrontPage = unstable_cache(
  async (): Promise<FrontRow[]> => {
    const { data, error } = await anonClient().rpc('get_front_page', { ...FRONT_PAGE_ARGS });
    if (error) throw new Error(`Could not load the front page: ${error.message}`);
    return (data ?? []) as FrontRow[];
  },
  ['front-page'],
  { tags: [STORIES_TAG], revalidate: STORIES_KEPT },
);
export const getPlainFrontPage = (): Promise<FrontRow[]> => lastGood('front', loadPlainFrontPage);

/** Pages of a list kept between requests: the ones people open. Deeper pages are read live. */
const KEPT_PAGES = 3;

const loadPlainList = unstable_cache(
  async (categoryId: string | null, sourceId: string | null, page: number): Promise<FeedArticle[]> => {
    const filters: FeedFilters = { categoryIds: categoryId ? [categoryId] : [], sourceIds: sourceId ? [sourceId] : [], search: '' };
    const { data, error } = await anonClient().rpc('get_feed', feedRpcArgs(filters, page));
    if (error) throw new Error(`Could not load the list: ${error.message}`);
    return (data ?? []) as FeedArticle[];
  },
  ['list'],
  { tags: [STORIES_TAG], revalidate: STORIES_KEPT },
);

/**
 * One page of a list for a visitor without mutes: the latest, one section or one newspaper. Null when this page is not
 * kept (a search, several newspapers, a deep page): the caller reads it live.
 */
export function getPlainList(filters: FeedFilters, page: number): Promise<FeedArticle[]> | null {
  const sources = filters.sourceIds ?? [];
  if (filters.search || page > KEPT_PAGES || filters.categoryIds.length > 1 || sources.length > 1) return null;
  const [category, source] = [filters.categoryIds[0] ?? null, sources[0] ?? null];
  return lastGood(`list ${category} ${source} ${page}`, () => loadPlainList(category, source, page));
}
