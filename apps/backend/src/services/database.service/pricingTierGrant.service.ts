import { Op } from 'sequelize';
import { sequelize } from '../../database';
import {
  PricingTierGrant,
  PricingTierGrantUser,
  User,
} from '../../database/models';
import {
  PricingTier,
  PricingTierGrantCreationAttributes,
} from '../../interfaces';

const withUsers = {
  include: [
    {
      model: User,
      as: 'users',
      attributes: ['id', 'email', 'first_name', 'last_name'],
      through: { attributes: [] },
    },
  ],
};

export const getActiveGrants = async (
  userId: string,
  at: Date
): Promise<{ tier: PricingTier; note: string | null }[]> => {
  const memberships = await PricingTierGrantUser.findAll({
    where: { user_id: userId },
  });

  const grants = await PricingTierGrant.findAll({
    attributes: ['tier', 'note'],
    order: [['starts_at', 'DESC']],
    where: {
      starts_at: { [Op.lte]: at },
      [Op.and]: [
        { [Op.or]: [{ ends_at: null }, { ends_at: { [Op.gt]: at } }] },
        {
          [Op.or]: [
            { applies_to_all: true },
            { id: { [Op.in]: memberships.map(row => row.grant_id) } },
          ],
        },
      ],
    },
  });

  return grants.map(({ tier, note }) => ({ tier, note: note ?? null }));
};

export const listGrants = async () =>
  PricingTierGrant.findAll({ ...withUsers, order: [['starts_at', 'DESC']] });

export const getGrantById = async (id: string) =>
  PricingTierGrant.findByPk(id, withUsers);

export const countUsersByIds = async (userIds: string[]) =>
  User.count({ where: { id: { [Op.in]: userIds } } });

export const createGrant = async (
  grant: PricingTierGrantCreationAttributes,
  userIds: string[]
) =>
  sequelize.transaction(async transaction => {
    const created = await PricingTierGrant.create(grant, { transaction });
    await PricingTierGrantUser.bulkCreate(
      userIds.map(user_id => ({ grant_id: created.id, user_id })),
      { transaction }
    );
    return created.id;
  });

export const updateGrant = async (
  id: string,
  changes: { ends_at?: Date | null; note?: string | null },
  userIds?: string[]
) =>
  sequelize.transaction(async transaction => {
    await PricingTierGrant.update(changes, { where: { id }, transaction });

    if (userIds) {
      await PricingTierGrantUser.destroy({
        where: { grant_id: id },
        transaction,
      });
      await PricingTierGrantUser.bulkCreate(
        userIds.map(user_id => ({ grant_id: id, user_id })),
        { transaction }
      );
    }
  });

export const deleteGrant = async (id: string) =>
  PricingTierGrant.destroy({ where: { id } });
