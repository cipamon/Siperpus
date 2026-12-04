/**
 * Utility to dynamically update the document favicon and apple-touch-icon in the DOM.
 */
export const DEFAULT_SITE_ICON_URL = '/assets/aistudio/image_0dc2c5e9.png';

export function applyDynamicFavicon(iconUrl?: string) {
  try {
    const cleanUrl = iconUrl?.trim() || DEFAULT_SITE_ICON_URL;

    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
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

    let appleLink = document.querySelector("link[rel='apple-touch-icon']") as HTMLLinkElement | null;
    if (!appleLink) {
      appleLink = document.createElement('link');
      appleLink.rel = 'apple-touch-icon';
      document.head.appendChild(appleLink);
    }
    appleLink.href = cleanUrl;
  } catch (err) {
    console.warn('Failed to update dynamic favicon:', err);
  }
}
