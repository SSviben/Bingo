import { Measure, User } from '../../database/models';
import { PRIVATE_USER_FIELDS } from '../../database/models/User';
import { MeasureCreationAttributes } from '../../interfaces';
import { AppError } from '../../utils/error';

export const createMeasure = async (measure: MeasureCreationAttributes) => {
  const existingMeasure = await Measure.findOne({
    where: {
      user_id: measure.user_id,
      challenge_id: measure.challenge_id,
      week_number: measure.week_number,
      type: measure.type,
    },
  });

  if (existingMeasure) {
    throw new AppError(new Error('Measure already exists'), 400);
  }

  const newMeasure = await Measure.create(measure);

  return newMeasure;
};

export const getMeasures = async (user_id: string, challenge_id: string) => {
  const existingMeasures = await Measure.findAll<Measure>({
    where: {
      user_id,
      challenge_id,
    },
  });

  if (!existingMeasures) {
    return [];
  }

  return existingMeasures;
};

export const getMeasuresByWeekNumber = async (
  challenge_id: string,
  week_number: number,
  user_id?: string
) => {
  const whereClause: Record<string, string | number> = {
    challenge_id,
    week_number,
  };

  if (user_id) {
    whereClause['user_id'] = user_id;
  }

  const existingMeasures = await Measure.findAll<Measure>({
    where: whereClause,
    include: [{ model: User, as: 'user', attributes: { exclude: PRIVATE_USER_FIELDS } }],
  });

  return existingMeasures;
};

export const getMeasuresByChallenge = async (challenge_id: string) => {
  const measures = await Measure.findAll<Measure>({
    where: { challenge_id },
    include: [{ model: User, as: 'user', attributes: { exclude: PRIVATE_USER_FIELDS } }],
    raw: true,
    nest: true,
  });

  const grouped: Record<string, any[]> = {};
  for (const measure of measures) {
    const uid = measure.user_id;
    if (!grouped[uid]) {
      grouped[uid] = [];
    }
    grouped[uid].push(measure);
  }

  return grouped;
};
