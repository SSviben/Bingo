import { AwardType, AwardTypes } from '../constants/awards';

export const hasAward = (
  awards: AwardType[] | undefined,
  awardType: AwardType
): boolean => {
  return awards?.includes(awardType) || false;
};

export const addAward = (
  awards: AwardType[] | undefined,
  awardType: AwardType
): AwardType[] => {
  if (!awards) return [awardType];
  if (awards.includes(awardType)) return awards;
  return [...awards, awardType];
};

export const removeAward = (
  awards: AwardType[] | undefined,
  awardType: AwardType
): AwardType[] => {
  if (!awards) return [];
  return awards.filter(award => award !== awardType);
};

export const getAwardDisplayName = (awardType: AwardType): string => {
  return awardType;
};

export const isBingoWinner = (awards: AwardType[] | undefined): boolean => {
  return hasAward(awards, AwardTypes.BINGO_WINNER);
};

export const isBingoComplete = (awards: AwardType[] | undefined): boolean => {
  return hasAward(awards, AwardTypes.BINGO_COMPLETE);
};

export const hasWeightlossAward = (
  awards: AwardType[] | undefined
): boolean => {
  return (
    hasAward(awards, AwardTypes.WEIGHTLOSS_ANY) ||
    hasAward(awards, AwardTypes.HIGHEST_WEIGHTLOSS)
  );
};
