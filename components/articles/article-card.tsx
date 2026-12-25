'use client';

import { memo } from 'react';
import Link from '@/components/site/paper-link';
import { ArticleImage, GRID_SIZES } from '@/components/articles/article-image';
import { BylineRow } from '@/components/articles/byline';
import { CategoryBadge } from '@/components/articles/category-badge';
import { DropCap } from '@/components/articles/drop-cap';
import { ActionDivider, ReadOnLink, SaveButton, ShareButton } from '@/components/articles/story-actions';
import { TopStoryStamp } from '@/components/articles/top-story-stamp';
import { useArticleActions } from '@/components/articles/use-article-actions';
import { Ornament } from '@/components/site/ornament';
import { TimeAgo } from '@/components/site/time-ago';
import { HiddenSlip } from '@/components/story/hidden-slip';
import { SheetLink } from '@/components/story/sheet-link';
import { StoryLink } from '@/components/story/story-link';
import { getCategoryStyle } from '@/lib/category-styles';
import { useHiddenStory } from '@/lib/hidden-stories';
import { formatReadingTime } from '@/lib/format';
import { sectionText } from '@/lib/i18n';
import { useI18n } from '@/lib/i18n/client';
import { paperPath } from '@/lib/routes';
import { authorName, cleanText, paperByline } from '@/lib/text';
import type { AlsoReported, FeedArticle } from '@/lib/types';
import { cn } from '@/lib/utils';

/** The grid's picture: a small thumbnail in a phone's story row, the column's width from 640px. */
const PHONE_ROW_SIZES = `(max-width: 639px) min(38vw, 10rem), ${GRID_SIZES}`;

export type StoryVariant = 'lead' | 'standard' | 'compact' | 'digest';

type ArticleCardProps = {
  article: FeedArticle;
  userId: string | null;
  eagerImage?: boolean;
  variant?: StoryVariant;
  /** The lead on the front page itself: franked with the red Top story seal. */
  topStory?: boolean;
  /** The same news from other papers, named under the top story. */
  alsoReported?: AlsoReported[];
};

/**
 * The other papers under the top story's summary: the paper's name and its own headline, each opening in the sheet. Phones
 * print only the names, on a line or two.
 */
function OtherPapers({ stories }: { stories: AlsoReported[] }) {
  const { t } = useI18n();
  return (
    <div className="mt-4 border-t border-rule/40 pt-3 sm:mt-5 xl:mt-4">
      <h3 className="kicker">{t.article.alsoReported}</h3>
      <ul className="mt-1.5 flex flex-wrap gap-x-4 sm:block sm:divide-y sm:divide-rule/30">
        {stories.map((story) => (
          <li key={story.id}>
            <SheetLink slug={story.slug} className="group/also inline-flex min-h-10 items-center sm:block sm:py-2">
              <span className="byline font-semibold text-foreground/85 underline decoration-(--ink-gold)/60 underline-offset-4 sm:no-underline">{paperByline(story.source_name)}</span>
              <span className="hidden font-display text-[1rem] font-medium leading-snug decoration-1 underline-offset-2 group-hover/also:underline sm:line-clamp-2">{cleanText(story.title)}</span>
            </SheetLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Save and Share, printed in the open like a line of type, and "Read on
 * [source]" framed apart as the way out to the publisher's site
 * (components/articles/story-actions.tsx), nothing behind a menu. In a story
 * card (narrower than 34rem: every card on a phone and in the desktop grid)
 * Save and Share share a line and the framed "Read on" spans the card under
 * them, so every card in a row looks the same whatever its source is called.
 * Where there is room (the lead story on a wide screen) all three sit on one
 * line. Everything starts flush with the text above it.
 */
function StoryActions({ article, userId, className }: { article: FeedArticle; userId: string | null; className?: string }) {
  const { saved, busy, toggleSave, share } = useArticleActions(article, userId);
  return (
    <div className={cn('@container', className)}>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1.5 @[34rem]:justify-end">
        <SaveButton saved={saved} disabled={busy} onToggle={toggleSave} className="pl-0" />
        <ActionDivider />
        <ShareButton onShare={share} />
        <ReadOnLink url={article.url} source={paperByline(article.source_name)} className="basis-full @[34rem]:ml-2 @[34rem]:basis-auto" />
      </div>
    </div>
  );
}

/**
 * The line under a lead story: "Read dispatch", Save, Share and Read on. Phones: like the story rows, they wait in the
 * quick-read sheet, so the next headlines come sooner.
 */
function LeadActions({ article, userId }: { article: FeedArticle; userId: string | null }) {
  const { t } = useI18n();
  return (
    <div className="mt-5 hidden flex-wrap items-center justify-between gap-3 border-t-[3px] border-double border-rule/40 pt-3 sm:flex">
      <StoryLink
        article={article}
        className="group/read inline-flex items-center gap-2.5 font-display text-[1.05rem] font-semibold text-(--brass-ink) hover:text-foreground"
      >
        {t.story.readDispatch}
        <Ornament name="fist" className="fist-poke h-[1rem] [--ornament-ink:currentColor]" />
      </StoryLink>
      {/* Fills the rest of the line beside "Read dispatch", or takes a line of its own when that is too narrow. */}
      <StoryActions article={article} userId={userId} className="min-w-[min(17rem,100%)] flex-1" />
    </div>
  );
}

function Byline({ article, withAuthor = false, withSection = false, className }: { article: FeedArticle; withAuthor?: boolean; withSection?: boolean; className?: string }) {
  const { t, fmt } = useI18n();
  const author = withAuthor ? authorName(article.author) : null;
  const readingTime = formatReadingTime(article.reading_minutes);
  return (
    <BylineRow className={className}>
      {withSection && (
        <span className="font-label text-[0.78rem] font-semibold uppercase tracking-[0.1em] text-(--section)">
          {sectionText(t, getCategoryStyle(article.category_name).key, article.category_name).name}
        </span>
      )}
      {author && <span className="block truncate">{fmt(t.story.by, { author })}</span>}
      <Link href={paperPath(article.source_name)} className="block truncate font-medium text-foreground/80 underline-offset-2 hover:underline">
        {paperByline(article.source_name)}
      </Link>
      <TimeAgo date={article.published_at} />
      {readingTime}
    </BylineRow>
  );
}

/**
 * One story, printed straight on the page (the grid around it draws the
 * column rules). Photographs sit in a dark photo plate (.photo-plate).
 */
function ArticleCardImpl({ article, userId, eagerImage, variant = 'standard', topStory = false, alsoReported = [] }: ArticleCardProps) {
  const title = cleanText(article.title);
  const summary = cleanText(article.summary);
  const section = getCategoryStyle(article.category_name).key ?? undefined;
  // Hidden from the sheet just now: a slip in its place (Undo, ×), or nothing once the slip is folded away.
  const hidden = useHiddenStory(article.id);
  if (hidden === 'dismissed') return null;
  if (hidden === 'hidden') return <HiddenSlip id={article.id} className="self-start" />;

  if (variant === 'lead') {
    return (
      <article className="flex w-full flex-col" data-section={section}>
        {/* The headline above everything else, as broadsheets print it, so the news is the first thing on screen (its section is in the byline). */}
        <div className="pb-3 sm:pb-4">
          <h2 className="headline text-[1.7rem] sm:text-[2.5rem] lg:text-[2.85rem]">
            <StoryLink article={article} className="decoration-2 underline-offset-4 hover:underline">
              {title}
            </StoryLink>
          </h2>
          <Byline article={article} withAuthor withSection className="mt-2 sm:mt-2.5" />
        </div>
        {/*
         * The photograph and the opening of the story read together: from 1280px side by side (the summary in a column
         * beside the picture), below that one above the other. The picture's height is capped (it used to stretch to the
         * height of the headlines beside it and push the summary off the first screen); cropped from a little above the
         * middle, so faces in a portrait keep their heads.
         */}
        <div className="xl:grid xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:items-start xl:gap-7">
          <figure className="relative">
            <StoryLink article={article} tabIndex={-1} aria-hidden="true" className="photo-plate">
              <ArticleImage
                src={article.image_url}
                alt=""
                category={article.category_name}
                width={1400}
                // Phones and tablets: the full width. From 1280px: the photo's column beside the summary.
                sizes="(min-width: 1280px) min(45vw, 700px), (min-width: 1024px) 62vw, 100vw"
                eager={eagerImage}
                className="aspect-video max-h-[clamp(12rem,42svh,27rem)] w-full object-[50%_30%] xl:aspect-[3/2]"
              />
            </StoryLink>
            {topStory && <TopStoryStamp className="absolute right-3 top-3 z-10 h-20 w-20 rotate-12 drop-shadow-[0_2px_3px_rgb(0_0_0/0.45)] sm:right-4 sm:top-4 sm:h-24 sm:w-24" />}
          </figure>
          <div className="min-w-0">
            {/* Beside the photo (from 1280px) the column is too narrow to justify without wide gaps: ragged there. */}
            {summary && <DropCap text={summary} className="news-text mt-4 text-[1.08rem] leading-relaxed text-foreground/90 sm:mt-5 xl:mt-0 xl:text-left!" />}
            {alsoReported.length > 0 && <OtherPapers stories={alsoReported.slice(0, 2)} />}
          </div>
        </div>
        <LeadActions article={article} userId={userId} />
      </article>
    );
  }

  // A section's photograph on the front page: the picture, the headline and its byline (its section is the digest's head).
  if (variant === 'digest') {
    return (
      // Phones: a row like the lists (the picture small on the left); from 640px the picture across the column.
      <article className="flex w-full gap-3.5 sm:flex-col sm:gap-0" data-section={section}>
        <StoryLink article={article} tabIndex={-1} aria-hidden="true" className="photo-plate w-[38%] max-w-[10rem] shrink-0 self-start sm:w-auto sm:max-w-none sm:self-auto">
          <ArticleImage
            src={article.image_url}
            alt=""
            category={article.category_name}
            width={800}
            sizes="(min-width: 1280px) 22vw, (min-width: 768px) 45vw, (min-width: 640px) 100vw, min(38vw, 10rem)"
            eager={eagerImage}
            className="aspect-[4/3] w-full sm:aspect-[16/10]"
          />
        </StoryLink>
        <div className="min-w-0 flex-1">
          <h3 className="headline text-[1.08rem] leading-snug sm:mt-3 sm:text-[1.25rem] sm:leading-tight">
            <StoryLink article={article} className="line-clamp-4 decoration-1 underline-offset-2 hover:underline sm:line-clamp-3">
              {title}
            </StoryLink>
          </h3>
          <Byline article={article} className="mt-1.5" />
        </div>
      </article>
    );
  }

  if (variant === 'compact') {
    return (
      <article className="group flex gap-3.5" data-section={section}>
        <div className="min-w-0 flex-1">
          <CategoryBadge name={article.category_name} />
          <h3 className="headline mt-1.5 text-[1.1rem]">
            <StoryLink article={article} className="line-clamp-3 decoration-1 underline-offset-2 hover:underline">
              {title}
            </StoryLink>
          </h3>
          <Byline article={article} className="mt-1.5" />
        </div>
        {article.image_url && (
          <StoryLink article={article} tabIndex={-1} aria-hidden="true" className="photo-plate mt-1 w-20 shrink-0 self-start sm:w-24">
            <ArticleImage src={article.image_url} alt="" category={article.category_name} width={240} sizes="6rem" className="aspect-square w-full" />
          </StoryLink>
        )}
      </article>
    );
  }

  return (
    // Phones: one story per row, the picture small on the left and the headline beside it, so a screen
    // holds five or six stories (Save and Share are in the quick-read sheet). From 640px: the full card.
    <article className="content-auto flex h-full w-full gap-3.5 sm:flex-col sm:gap-0" data-section={section}>
      <StoryLink article={article} tabIndex={-1} aria-hidden="true" className="photo-plate w-[38%] max-w-[10rem] shrink-0 self-start sm:w-auto sm:max-w-none sm:self-auto">
        <ArticleImage
          src={article.image_url}
          alt=""
          category={article.category_name}
          width={800}
          sizes={PHONE_ROW_SIZES}
          eager={eagerImage}
          className="aspect-[4/3] w-full sm:aspect-[16/10]"
        />
      </StoryLink>
      <div className="flex min-w-0 flex-1 flex-col sm:pt-4">
        <div className="hidden sm:block">
          <CategoryBadge name={article.category_name} />
        </div>
        <h3 className="headline text-[1.08rem] leading-snug sm:mt-2.5 sm:text-[1.32rem] sm:leading-tight">
          <StoryLink article={article} className="line-clamp-4 decoration-1 underline-offset-2 hover:underline sm:line-clamp-3">
            {title}
          </StoryLink>
        </h3>
        {summary && <p className="mt-2 hidden text-[0.97rem] leading-relaxed text-foreground/80 sm:line-clamp-3">{summary}</p>}
        <Byline article={article} className="mt-1.5 sm:mt-3" />
        <StoryActions article={article} userId={userId} className="mt-auto hidden pt-2 sm:block" />
      </div>
    </article>
  );
}

export const ArticleCard = memo(ArticleCardImpl);
