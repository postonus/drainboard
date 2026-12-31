import { createGetUrl } from 'fumadocs-core/source';

export const appName = 'Drainboard';
export const siteUrl = 'https://drainboard.pages.dev';
export const docsRoute = '/docs';
export const docsImageRoute = '/og/docs';

export const gitConfig = {
  user: 'postonus',
  repo: 'drainboard',
  branch: 'main',
};

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, 'image.webp'];

  return { segments, url: getImageUrl(segments, page.locale) };
}
