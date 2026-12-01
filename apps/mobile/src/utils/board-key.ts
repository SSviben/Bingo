import { BingoCard } from '../types';

export const setupBoardKey = (cards: BingoCard[]): string =>
  cards
    .filter(card => card.count > 0)
    .map(card => `${card.id}:${card.count}`)
    .sort()
    .join('|');
