import { ChallengeCategory } from '../../database/models';

let weightTrackingIds: Promise<Set<string>> | null = null;

const loadWeightTrackingIds = async () => {
  const categories = await ChallengeCategory.findAll({
    where: { tracks_weight: true },
    attributes: ['id'],
  });

  return new Set(categories.map(category => category.id));
};

export const getWeightTrackingCategoryIds = async (): Promise<Set<string>> => {
  if (!weightTrackingIds) {
    weightTrackingIds = loadWeightTrackingIds().catch(error => {
      weightTrackingIds = null;
      throw error;
    });
  }

  return weightTrackingIds;
};

export const isWeightTrackingCategory = async (
  categoryId?: string | null
): Promise<boolean> => {
  if (!categoryId) {
    return false;
  }

  return (await getWeightTrackingCategoryIds()).has(categoryId);
};

export const getAllChallengeCategories = async () => {
  const challengeCategories = await ChallengeCategory.findAll();

  return challengeCategories;
};

export const getChallengeCategoryById = async (id: string) => {
  const challengeCategory = await ChallengeCategory.findByPk(id);

  return challengeCategory;
};

export const createChallengeCategory = async (
  challengeCategory: ChallengeCategory
) => {
  const newChallengeCategory = await ChallengeCategory.create(
    challengeCategory
  );
  weightTrackingIds = null;
  return newChallengeCategory;
};
