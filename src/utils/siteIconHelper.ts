/**
 * Utility to dynamically update the document favicon and apple-touch-icon in the DOM.
 */
export const DEFAULT_SITE_ICON_URL = '/assets/aistudio/image_0dc2c5e9.png';
const BROWSER_TAB_FAVICON_URL = '/favicon-perpus.png';

export function applyDynamicFavicon(iconUrl?: string) {
  try {
    const raw = iconUrl?.trim() || '';
    const isDefaultOrLegacy =
      !raw ||
      raw === '/icon.svg' ||
      raw === DEFAULT_SITE_ICON_URL ||
      raw === '/favicon.ico';
    const cleanUrl = isDefaultOrLegacy ? BROWSER_TAB_FAVICON_URL : raw;

    const existingLinks = Array.from(
      document.querySelectorAll("link[rel~='icon']")
    ) as HTMLLinkElement[];

    const targetLinks =
      existingLinks.length > 0
        ? existingLinks
        : (() => {
            const created = document.createElement('link');
            created.rel = 'icon';
            document.head.appendChild(created);
            return [created];
          })();

    for (const link of targetLinks) {
      if (/\.svg(\?|$)/i.test(cleanUrl) || cleanUrl.startsWith('data:image/svg+xml')) {
        link.type = 'image/svg+xml';
      } else if (/\.png(\?|$)/i.test(cleanUrl) || cleanUrl.startsWith('data:image/png')) {
        link.type = 'image/png';
      } else if (/\.ico(\?|$)/i.test(cleanUrl)) {
        link.type = 'image/x-icon';
      } else {
        link.removeAttribute('type');
      }
      link.href = cleanUrl;
    }

    let appleLink = document.querySelector("link[rel='apple-touch-icon']") as HTMLLinkElement | null;
    if (!appleLink) {
      appleLink = document.createElement('link');
      appleLink.rel = 'apple-touch-icon';
      document.head.appendChild(appleLink);
    }
    appleLink.href = isDefaultOrLegacy ? '/apple-touch-icon-perpus.png' : cleanUrl;
  } catch (err) {
    console.warn('Failed to update dynamic favicon:', err);
  }
}
