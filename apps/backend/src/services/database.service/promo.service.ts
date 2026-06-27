import Promo from '../../database/models/Promo';
import {
  PromoCreationAttributes,
  PromoUpdateAttributes,
} from '../../interfaces/promo.interface';

export const createPromo = async (promo: PromoCreationAttributes) => {
  const newPromo = await Promo.create(promo);
  return newPromo.get();
};

export const getPromoByCode = async (code: string) => {
  const promo = await Promo.findOne({ where: { code, deleted: false } });
  return promo;
};

export const getPromos = async () => {
  // Admin listing returns all promos (including soft-deleted) so the dashboard
  // can show their status and offer Restore. Active-use lookups go through
  // getPromoByCode, which still filters out deleted promos.
  const promos = await Promo.findAll();
  return promos;
};

export const getPromoById = async (id: string) => {
  const promo = await Promo.findByPk(id);
  return promo;
};

export const togglePromoDeleted = async (id: string) => {
  const promo = await Promo.findByPk(id);
  if (!promo) {
    return null;
  }
  await promo.update({ deleted: !promo.deleted });
  return promo.get();
};

export const updatePromo = async (id: string, promo: PromoUpdateAttributes) => {
  const updatedPromo = await Promo.update(promo, {
    where: { id },
    returning: true,
  });

  return updatedPromo[1][0];
};

export const decrementPromoUsage = async (id: string) => {
  const promo = await Promo.findByPk(id);
  if (!promo) {
    throw new Error('Promo not found');
  }

  const newUsageLimit = Math.max(0, promo.usage_limit - 1);
  await promo.update({ usage_limit: newUsageLimit });
  return promo;
};

export const deletePromo = async (id: string) => {
  const deletedPromo = await Promo.destroy({ where: { id } });
  return deletedPromo;
};
