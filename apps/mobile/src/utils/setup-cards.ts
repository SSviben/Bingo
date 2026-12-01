import { COLORS } from '../theme';
import { BingoCard } from '../types';

const nameKey = (name: string) => (name || '').trim().toLowerCase();

const byPreference = (a: BingoCard, b: BingoCard) =>
  b.count - a.count ||
  Number(a.type === 'custom') - Number(b.type === 'custom') ||
  a.id.localeCompare(b.id);

export const isUnsavedCustomCard = (card: BingoCard) =>
  card.id.startsWith('custom-');

export const toSetupCards = (
  catalogue: any[],
  cardIds: string[] = []
): BingoCard[] => {
  const groups = new Map<string, BingoCard[]>();

  for (const card of catalogue) {
    const member: BingoCard = {
      id: card.id,
      name: card.name,
      color: card.color,
      font_color: card.font_color || COLORS.primary.black,
      font_name: card.font_name || 'Poppins-Regular',
      type: card.type || 'default',
      count: cardIds.filter(id => id === card.id).length,
    };
    const key = nameKey(card.name);
    groups.set(key, [...(groups.get(key) ?? []), member]);
  }

  return Array.from(groups.values()).map(members => ({
    ...[...members].sort(byPreference)[0],
    count: members.reduce((sum, member) => sum + member.count, 0),
  }));
};

export const addSetupCard = (
  cards: BingoCard[],
  newCard: BingoCard
): BingoCard[] => {
  const key = nameKey(newCard.name);
  if (!cards.some(card => nameKey(card.name) === key)) {
    return [...cards, newCard];
  }
  return cards.map(card =>
    nameKey(card.name) === key
      ? { ...card, count: card.count + newCard.count }
      : card
  );
};

export const setupBoardKey = (cards: BingoCard[]): string =>
  cards
    .filter(card => card.count > 0)
    .map(card => `${card.id}:${card.count}`)
    .sort()
    .join('|');
