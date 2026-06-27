import { ChallengeCategory } from '../../database/models';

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
  return newChallengeCategory;
};
