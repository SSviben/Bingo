// Single source of truth for site-wide constants. See docs/features/marketing-website.md.
export const SOCIAL_LINKS = [
  { name: 'Instagram', label: '@healthbingoapp', href: 'https://www.instagram.com/healthbingoapp/' },
  { name: 'Facebook', label: 'Health Bingo', href: 'https://www.facebook.com/profile.php?id=61595081087385' },
] as const;

export const GET_APP_ANCHOR = 'get-the-app';

export const SITE = {
  name: 'Health Bingo',
  // Canonical host — keep in sync with astro.config.mjs `site`.
  url: 'https://www.healthbingo.com.au',
  locale: 'en-AU',
  lang: 'en-AU',
  // Brand line / default messaging.
  tagline: 'Play Your Way To Health',
  description:
    'Health Bingo turns healthy habits into a game. Join a challenge, tick off your weekly bingo card, earn points and badges, and climb the leaderboard with friends — all in one free app.',
  // Operating entity (used in Organization JSON-LD + footer).
  legalName: 'Blue Day Enterprises Pty Ltd',
  supportEmail: 'support@healthbingo.com.au',
  // Default Open Graph share image. Reuses the hero poster until a purpose-built
  // share asset exists — must name a file that is actually in /public.
  ogImage: '/hero-poster.png',
  social: SOCIAL_LINKS.map((link) => link.href),
} as const;

// Only place store URLs live; swap here and they update everywhere.
export const STORE_LINKS = {
  appStore: 'https://apps.apple.com/us/app/healthbingo/id6753671025',
  googlePlay:
    'https://play.google.com/store/apps/details?id=com.healthbingo',
} as const;

export const NAV_LINKS = [
  { label: 'How it works', href: '/#how-it-works' },
  { label: 'Why it works', href: '/why-it-works' },
  { label: 'Features', href: '/#features' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Blog', href: '/blog' },
] as const;

export const FOOTER_LINKS = [
  { label: 'Support', href: '/support' },
  { label: 'Community Guidelines', href: '/community-guidelines' },
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
  { label: 'Delete Account', href: '/delete-account' },
] as const;
