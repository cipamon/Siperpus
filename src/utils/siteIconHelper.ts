/**
 * Utility to dynamically update the document favicon and apple-touch-icon in the DOM.
 */
export function applyDynamicFavicon(iconUrl?: string) {
  try {
    const cleanUrl = iconUrl?.trim() || '/icon.svg';

    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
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
