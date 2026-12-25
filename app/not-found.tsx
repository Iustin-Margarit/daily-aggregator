import Link from '@/components/site/paper-link';
import { Logo } from '@/components/site/logo';
import { EmptyState } from '@/components/site/empty-state';
import { Button } from '@/components/ui/button';
import { getI18n } from '@/lib/i18n/server';
import { LATEST_PATH, SAVED_PATH, SEARCH_PATH, SECTIONS_PATH } from '@/lib/routes';

export default async function NotFound() {
  const { t } = await getI18n();
  const places = [
    [LATEST_PATH, t.front.allLatest],
    [SECTIONS_PATH, t.nav.sections],
    [SAVED_PATH, t.nav.saved],
    [SEARCH_PATH, t.toolbar.searchTab],
  ] as const;
  return (
    <div className="container flex min-h-screen max-w-2xl flex-col py-8">
      <header className="text-center">
        <Logo />
      </header>
      <main id="main" className="flex flex-1 flex-col justify-center gap-7 py-8">
        <EmptyState
          level={1}
          className="w-full"
          engraving="kitten-peer"
          title={t.errors.notFound}
          description={t.errors.notFoundNote}
          action={
            <Button asChild>
              <Link href="/">{t.errors.backToFront}</Link>
            </Button>
          }
        />
        {/* The rest of the paper, for a reader who took a wrong turning. */}
        <nav aria-label={t.nav.main}>
          <ul className="flex flex-wrap justify-center gap-x-6 gap-y-1">
            {places.map(([href, name]) => (
              <li key={href}>
                <Link href={href} className="inline-flex min-h-10 items-center font-display text-[1.02rem] font-semibold text-(--brass-ink) underline decoration-1 underline-offset-4 hover:text-foreground hover:decoration-2">
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </main>
    </div>
  );
}
