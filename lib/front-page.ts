import type { Category, FeedArticle } from '@/lib/types';

/**
 * One row of get_front_page: a story with its place in its section, among the newest, and among the
 * news most papers carry (lead_rank 1-3), each null when it has none.
 */
export type FrontRow = FeedArticle & { section_rank: number | null; latest_rank: number | null; lead_rank?: number | null };

export type SectionDigest = {
  category: Category;
  /** The section's story with a photograph, printed large (null when none has one). */
  photo: FeedArticle | null;
  /** The next headlines, one line each. */
  lines: FeedArticle[];
};

export type FrontPage = {
  lead: FeedArticle | null;
  /** "Latest dispatches": the newest headlines after the lead. */
  dispatches: FeedArticle[];
  digests: SectionDigest[];
};

/** The sections whose stories may lead the paper (get_front_page's leads use the same names). */
export const LEAD_SECTIONS: readonly string[] = ['World', 'Technology'];

export const DISPATCH_COUNT = 11;
/** More of the newest than are printed: some are left out as the same news as a story already on the page. */
const SPARE_DISPATCHES = 13;
export const DIGEST_LINES = 4;
/** get_front_page's arguments: enough per section to fill a digest after the stories printed above it. */
export const FRONT_PAGE_ARGS = { p_per_section: 8, p_latest: DISPATCH_COUNT + SPARE_DISPATCHES } as const;

const byRank = (key: 'section_rank' | 'latest_rank') => (a: FrontRow, b: FrontRow) => (a[key] ?? 0) - (b[key] ?? 0);

/** Two headlines at least this alike tell the same news (the threshold of join_story_group, "Also reported by"). */
const SAME_NEWS = 0.45;

/** A headline's three-letter pieces, as Postgres's pg_trgm cuts them. */
function trigrams(title: string): Set<string> {
  const pieces = new Set<string>();
  for (const word of title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    const padded = `  ${word} `;
    for (let i = 0; i + 3 <= padded.length; i++) pieces.add(padded.slice(i, i + 3));
  }
  return pieces;
}

/** Whether two headlines tell the same news. */
export function sameNews(a: string, b: string): boolean {
  const [first, second] = [trigrams(a), trigrams(b)];
  if (first.size === 0 || second.size === 0) return false;
  let shared = 0;
  for (const piece of first) if (second.has(piece)) shared++;
  return shared / (first.size + second.size - shared) >= SAME_NEWS;
}

/** The first of each piece of news, leaving out what `printed` already tells. */
export function oncePerNews<T extends { title: string }>(stories: T[], printed: { title: string }[] = []): T[] {
  const kept: T[] = [];
  for (const story of stories) {
    if (![...printed, ...kept].some((other) => sameNews(other.title, story.title))) kept.push(story);
  }
  return kept;
}

/** Words too common in headlines to tell two pieces of news apart. */
const COMMON_WORDS = new Set(
  'about after again against ahead amid also back been before being best between could does down during each even every first from have here into just last latest live make many more most much must news next only over people report reports review said says show some still stop stops than that their them then there these they this three time today under want what when where which while will with without world would year years your'.split(' '),
);

const tellingWords = (title: string) =>
  new Set((title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => word.length > 3 && !COMMON_WORDS.has(word)));

/**
 * Whether a headline is probably about the lead's news too: it shares two telling words with one of its headlines.
 * Looser than sameNews, so it only keeps the dispatches beside the lead varied; its section still prints the story.
 */
export function aboutTheSame(title: string, told: { title: string }[]): boolean {
  const words = tellingWords(title);
  return told.some((other) => [...tellingWords(other.title)].filter((word) => words.has(word)).length >= 2);
}

const newestFirst = (rows: FrontRow[]) => rows.filter((r) => r.latest_rank !== null).sort(byRank('latest_rank'));

/**
 * The lead story from get_front_page's rows:
 * - the lead is the news most papers carry (lead_rank 1: 3+ papers in a day, scored in get_front_page);
 *   only World or Technology stories lead (LEAD_SECTIONS, the same list as get_front_page); when nothing
 *   qualifies, the newest of those with a photograph, else the newest story with a photograph among the
 *   five newest (or the newest).
 */
export function pickLead(rows: FrontRow[]): FrontRow | null {
  const latest = newestFirst(rows);
  const covered = rows.find((r) => r.lead_rank === 1);
  const fromDesk = rows
    .filter((r) => r.image_url && LEAD_SECTIONS.includes(r.category_name))
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))[0];
  const withPhoto = latest.slice(0, 5).find((r) => r.image_url);
  return covered ?? fromDesk ?? withPhoto ?? latest[0] ?? null;
}

/**
 * The front page from get_front_page's rows. A piece of news is printed once: the lead's other papers
 * (`alsoReported`, listed under it) and headlines alike to one already printed are left out.
 * - the lead (pickLead);
 * - the dispatches are the next newest headlines, on other news than the lead;
 * - each section gets a digest of its newest stories not already printed above, in the
 *   paper's order.
 * A section whose stories were all printed above repeats them rather than vanish.
 */
export function buildFrontPage(rows: FrontRow[], categories: Category[], alsoReported: { id: string; title: string }[] = []): FrontPage {
  const lead = pickLead(rows);
  const told = new Set(alsoReported.map((story) => story.id));
  const top = lead ? [lead, ...alsoReported] : [];
  const dispatches = oncePerNews(
    newestFirst(rows).filter((r) => r.id !== lead?.id && !told.has(r.id) && !aboutTheSame(r.title, top)),
    top,
  ).slice(0, DISPATCH_COUNT);
  const printed: { title: string }[] = [...top, ...dispatches];
  const printedIds = new Set([lead?.id, ...told, ...dispatches.map((r) => r.id)]);

  const digests: SectionDigest[] = [];
  for (const category of categories) {
    const all = rows.filter((r) => r.category_id === category.id && r.section_rank !== null).sort(byRank('section_rank'));
    if (all.length === 0) continue;
    const fresh = oncePerNews(all.filter((r) => !printedIds.has(r.id)), printed);
    const stories = fresh.length > 0 ? fresh : all;
    // The section's picture shows other news than the lead's when it can; such a story still keeps its line below.
    const photo = stories.find((r) => r.image_url && !aboutTheSame(r.title, top)) ?? stories.find((r) => r.image_url) ?? null;
    const lines = stories.filter((r) => r !== photo).slice(0, photo ? DIGEST_LINES : DIGEST_LINES + 1);
    digests.push({ category, photo, lines });
    printed.push(...(photo ? [photo] : []), ...lines);
  }
  return { lead, dispatches, digests };
}
