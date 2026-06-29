import {
  AwardType,
  AwardTypes,
  AwardTypesList,
  AwardPoints,
  AwardDescriptions,
} from '@healthbingo/domain';
import { COLORS } from '../theme';

const AWARD_VISUALS: Record<AwardType, { icon: string; color: string }> = {
  [AwardTypes.BINGO_WINNER]: { icon: 'emoji-events', color: COLORS.primary.gold },
  [AwardTypes.BINGO_COMPLETE]: { icon: 'check-circle', color: COLORS.primary.green },
  [AwardTypes.WEIGHTLOSS_ANY]: { icon: 'scale', color: COLORS.gray.mediumDark },
  [AwardTypes.HIGHEST_WEIGHTLOSS]: { icon: 'star', color: COLORS.primary.gold },
  [AwardTypes.STREAK_POINTS]: { icon: 'local-fire-department', color: COLORS.primary.red },
};

export const AWARDS = AwardTypesList.map(name => ({
  name,
  icon: AWARD_VISUALS[name].icon,
  color: AWARD_VISUALS[name].color,
  points: AwardPoints[name],
  description: AwardDescriptions[name],
}));
