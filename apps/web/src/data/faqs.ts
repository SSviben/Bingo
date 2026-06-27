/**
 * Shared FAQ source — used by the landing teaser (first few) and /faq (all).
 * Answer-first wording; copy must stay accurate (see ../config/site.ts and
 * docs/features/marketing-website.md §2). No invented features or stats.
 */
export interface Faq {
  q: string;
  a: string;
}

export const FAQS: Faq[] = [
  {
    q: 'Is Health Bingo free?',
    a: 'Yes. Health Bingo is free to download and free to join. The only time anyone pays is when a person creates a Premium challenge — that creator pays a single one-time fee, and everyone they invite plays for free. There is no subscription.',
  },
  {
    q: 'How does Health Bingo work?',
    a: 'You join a wellness challenge built around a weekly bingo card of healthy-habit tasks. Each week you tick off tasks as you complete them, earn points and badges, and climb the leaderboard alongside your friends.',
  },
  {
    q: 'Can I play with friends and family?',
    a: 'Yes — Health Bingo is built to be social. Invite friends and family to your challenge, chat together in the app, and keep each other accountable as you all work toward healthier habits.',
  },
  {
    q: 'What is on a bingo card?',
    a: 'Each challenge uses a weekly bingo card filled with wellness tasks — small, achievable healthy habits. You complete tasks through the week and mark them off, just like a game of bingo.',
  },
  {
    q: 'How do points and badges work?',
    a: 'You earn points for the tasks you complete each week, and unlock badges as you build momentum. Points rank you and your friends on the challenge leaderboard.',
  },
  {
    q: 'What is a Premium challenge, and who pays for it?',
    a: 'A Premium challenge is a paid challenge type that the organiser chooses when creating it. Only the person who creates the Premium challenge pays, and it is a one-time payment — never a subscription. People who join the challenge never pay.',
  },
  {
    q: 'Is there a weight-loss challenge?',
    a: 'Yes. Some challenges are weight-loss challenges, which add weight-based awards on top of the usual points and badges, so groups can work toward shared weight goals.',
  },
  {
    q: 'What devices does Health Bingo run on?',
    a: 'Health Bingo is available as a free app on both iOS (App Store) and Android (Google Play).',
  },
  {
    q: 'How do I get help or give feedback?',
    a: 'Email us any time at support@healthbingo.com.au — we would love to hear your questions and feedback.',
  },
];
