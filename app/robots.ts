import type { MetadataRoute } from 'next';

/** Crawlers that feed AI models or research, not a search page people use. They read every page many times a day
 *  (71,000 requests in one day, December 2026), which a free server and database cannot carry. */
const HEAVY_CRAWLERS = [
  'GoogleOther', 'Google-Extended', 'GPTBot', 'meta-externalagent', 'meta-webindexer', 'CCBot', 'Bytespider', 'Amazonbot',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: HEAVY_CRAWLERS, disallow: '/' },
      { userAgent: '*', allow: ['/', '/article/', '/latest', '/section/'], disallow: ['/admin', '/api', '/saved', '/search', '/settings', '/sections', '/profile', '/onboarding', '/feed', '/auth', '/latest?', '/section/*?', '/paper/*?'] },
    ],
  };
}
