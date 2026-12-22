import Link from 'next/link';
import { Engraving } from '@/components/site/engraving';
import { KeysCardButton } from '@/components/site/keyboard-reading';
import { Masthead } from '@/components/site/logo';
import { Phrases } from '@/components/ui/phrases';
import { getCategoryStyle } from '@/lib/category-styles';
import { getSections } from '@/lib/data/cached';
import { sectionText } from '@/lib/i18n';
import { getI18n } from '@/lib/i18n/server';
import { FRONT_PATH, LATEST_PATH, SAVED_PATH, SEARCH_PATH, sectionPath, SETTINGS_PATH } from '@/lib/routes';
import { siteConfig } from '@/lib/site';

const linkClass =
  'inline-flex min-h-9 items-center font-display text-[1.02rem] font-medium text-foreground/85 decoration-(--ink-gold) underline-offset-4 hover:text-foreground hover:underline';

/**
 * The foot of every page: the nameplate and its cat, then the way to every section and page of the paper (a reader who
 * has reached the end need not climb back up), and the imprint in small type. Phones leave out the paper's own pages:
 * their bottom bar has them.
 */
export async function SiteFooter() {
  const [{ t, fmt, rich }, sections] = await Promise.all([getI18n(), getSections().catch(() => [])]);
  const { author } = siteConfig;
  const pages = [
    [FRONT_PATH, t.nav.front],
    [LATEST_PATH, t.front.allLatest],
    [SAVED_PATH, t.nav.saved],
    [SEARCH_PATH, t.toolbar.searchTab],
    [SETTINGS_PATH, t.nav.settings],
  ] as const;
  return (
    <footer className="mt-16">
      <div className="container">
        <div className="card-ornate px-6 pb-6 pt-8 sm:px-10">
          <div className="grid grid-cols-1 gap-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:gap-0">
            <div className="flex flex-col items-center justify-center gap-2.5 text-center md:pr-8">
              <Engraving name="kitten-curious" className="h-16 sm:h-20" label={t.footer.catLabel} />
              {/* One line on the narrowest phones too (the title is about 8.9 times as wide as its font size). */}
              <Masthead className="whitespace-nowrap text-[min(1.75rem,7.6vw)] min-[400px]:text-[2rem]" />
              <p className="text-balance font-display text-[1.02rem] italic text-muted-foreground">
                <Phrases text={t.footer.motto} />
              </p>
            </div>
            <nav aria-label={t.footer.index} className="grid grid-cols-1 gap-x-8 border-t border-rule/35 pt-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:border-l md:border-t-0 md:py-1 md:pl-10">
              <div>
                <p className="kicker">{t.nav.sections}</p>
                <ul className="mt-1.5 grid grid-cols-2 gap-x-4 sm:gap-x-6">
                  {sections.map((category) => {
                    const { key } = getCategoryStyle(category.name);
                    return (
                      <li key={category.id} data-section={key ?? undefined}>
                        <Link href={sectionPath(category.name)} prefetch={false} className={linkClass}>
                          {sectionText(t, key, category.name).name}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="hidden sm:block">
                <p className="kicker">{t.footer.thePaper}</p>
                <ul className="mt-1.5">
                  {pages.map(([href, name]) => (
                    <li key={href}>
                      <Link href={href} prefetch={false} className={linkClass}>
                        {name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </nav>
          </div>
          <div className="mt-7 flex flex-col items-center gap-2.5 border-t-[3px] border-double border-rule/40 pt-4 text-center">
            <p className="max-w-4xl text-balance text-[0.84rem] leading-relaxed text-muted-foreground">{t.footer.credits}</p>
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1.5">
              <p className="font-label text-[0.82rem] text-muted-foreground">
                © {new Date().getFullYear()} <span lang="en">{siteConfig.name}</span> · {t.footer.printed}
              </p>
              <KeysCardButton label={t.keys.footer} />
              {/* The colophon, set small in italic beside the imprint, as printers signed their work. */}
              <p className="font-display text-[0.86rem] italic text-muted-foreground/90">
                {rich(t.footer.builtBy, {
                  name: (
                    <a
                      href={author.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={fmt(t.footer.github, { name: author.name })}
                      className="not-italic font-medium text-foreground/80 underline decoration-(--ink-gold)/60 underline-offset-4 transition-colors hover:text-foreground hover:decoration-(--ink-gold)"
                    >
                      {author.name}
                    </a>
                  ),
                })}
              </p>
            </div>
          </div>
        </div>
      </div>
      <div className="h-6" />
    </footer>
  );
}
