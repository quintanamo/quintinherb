/**
 * Splash page settings — edit this file to customize.
 *
 * Weather needs fetch(); open this page via http:// (e.g. python3 -m http.server)
 * or GitHub Pages, not file://
 */

export const NAME = 'Quintin';

export const ZIP = '17301';

export const LINKS = [
  { label: 'TrueNAS', href: 'https://harlequin:444' },
  { label: 'Home Assistant', href: 'http://home.quintinherb.net' },
  { label: 'Mealie', href: 'https://mealie.quintinherb.net' },
  { label: 'Booklore', href: 'http://books.quintinherb.net' },
  { label: 'Crafty', href: 'https://minecraft.quintinherb.net' },
];

/** Set to an image URL string, or null for gradient only */
export const BACKGROUND_IMAGE = null;

/** 0–1; only used when BACKGROUND_IMAGE is set */
export const BACKGROUND_IMAGE_OPACITY = 0.45;

/**
 * Paste the iframe src from Google Calendar → Settings → Integrate calendar → Embed.
 * Leave empty to hide the calendar section.
 */
export const CALENDAR_EMBED_URL = 'https://calendar.google.com/calendar/embed?src=herbquintin%40gmail.com&ctz=America%2FNew_York';

/**
 * Merged into CALENDAR_EMBED_URL when the calendar loads (Google embed params).
 * bgcolor: hex without # — pick a color close to your page background.
 */
export const CALENDAR_THEME = {
  bgcolor: '1a0a2e',
  showTitle: '0',
  showPrint: '0',
  showTz: '0',
};

/**
 * Google does not expose white text in embeds. When true, a CSS filter on the
 * iframe inverts colors so text reads light on your glass card (event colors shift).
 */
export const CALENDAR_INVERT_COLORS = true;

/** Milliseconds without input before screensaver activates */
export const IDLE_MS = 4 * 60 * 1000;

/** Max drift in pixels when screensaver is active */
export const DRIFT_AMPLITUDE_PX = 12;