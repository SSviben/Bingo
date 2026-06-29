export const AwardTypes = {
  BINGO_WINNER: 'Bingo Winner',
  BINGO_COMPLETE: 'Bingo Complete',
  WEIGHTLOSS_ANY: 'Weightloss Any',
  HIGHEST_WEIGHTLOSS: 'Highest Weightloss',
  STREAK_POINTS: 'Streak Points',
} as const;

export type AwardType = (typeof AwardTypes)[keyof typeof AwardTypes];

export const AwardTypesList: AwardType[] = [
  AwardTypes.BINGO_WINNER,
  AwardTypes.BINGO_COMPLETE,
  AwardTypes.WEIGHTLOSS_ANY,
  AwardTypes.HIGHEST_WEIGHTLOSS,
  AwardTypes.STREAK_POINTS,
];

export const AwardDescriptions = {
  [AwardTypes.BINGO_WINNER]: 'First person to complete Bingo for the week',
  [AwardTypes.BINGO_COMPLETE]: 'Completed the Bingo card that week',
  [AwardTypes.WEIGHTLOSS_ANY]: 'Logged a weight loss (percentage-based)',
  [AwardTypes.HIGHEST_WEIGHTLOSS]: 'Highest percentage weight loss for the week',
  [AwardTypes.STREAK_POINTS]: 'Earn a point for earning badges in 2 or more consecutive weeks',
} as const;

export const AwardPoints = {
  [AwardTypes.BINGO_WINNER]: 2,
  [AwardTypes.BINGO_COMPLETE]: 1,
  [AwardTypes.WEIGHTLOSS_ANY]: 1,
  [AwardTypes.HIGHEST_WEIGHTLOSS]: 2,
  [AwardTypes.STREAK_POINTS]: 1,
} as const;
