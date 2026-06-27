import { Op, Order } from 'sequelize';
import { BingoCard } from '../../database/models';
import { BingoCardAttributes, BingoCardCreationAttributes, BingoCardType } from '../../interfaces';

export interface GetBingoCardsQueryParams {
  sort?: string;
  desc?: boolean;
  pageNumber?: number;
  pageSize?: number;
  searchTerm?: string;
}

export interface GetBingoCardsResult {
  bingoCards: BingoCardAttributes[];
  total: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}

export const createBingoCards = async (
  bingoCards: BingoCardCreationAttributes[]
) => {
  const newBingoCards = await BingoCard.bulkCreate(bingoCards, {
    returning: true,
  });
  return newBingoCards.map(card => card.get());
};

export const getBingoCards = async (
  category_ids: string[],
  user_id: string,
  isAdmin: boolean,
  params?: GetBingoCardsQueryParams
): Promise<GetBingoCardsResult> => {
  const {
    sort = 'created_at',
    desc = true,
    pageNumber = 1,
    pageSize = 50,
    searchTerm,
  } = params || {};

  const whereClause: {
    category_ids?: { [Op.contains]: string[] };
    name?: { [Op.iLike]: string };
    [Op.or]?: Array<{
      type: BingoCardType;
      created_by?: string;
    }>;
  } = {
    [Op.or]: isAdmin
      ? [
        { type: BingoCardType.DEFAULT },
        { type: BingoCardType.CUSTOM },
      ]
      : [
        { type: BingoCardType.DEFAULT },
        { type: BingoCardType.CUSTOM, created_by: user_id },
      ],
  };

  if (category_ids && category_ids.length > 0 && category_ids[0]) {
    whereClause.category_ids = {
      [Op.contains]: category_ids,
    };
  }

  if (searchTerm) {
    whereClause.name = {
      [Op.iLike]: `%${searchTerm}%`,
    };
  }

  let order: Order | undefined;
  let limit: number | undefined;
  let offset: number | undefined;

  if (isAdmin) {
    const validSortFields = [
      'created_at',
      'updated_at',
      'name',
      'type',
    ];
    const sortField = validSortFields.includes(sort) ? sort : 'created_at';
    order = [[sortField, desc ? 'DESC' : 'ASC']];

    const page = Math.max(1, pageNumber);
    limit = Math.max(1, Math.min(100, pageSize));
    offset = (page - 1) * limit;
  }

  const { count, rows } = await BingoCard.findAndCountAll({
    where: whereClause as never,
    ...(order && { order }),
    ...(limit !== undefined && { limit }),
    ...(offset !== undefined && { offset }),
    raw: true,
    nest: true,
  });

  const totalPages = isAdmin && limit ? Math.ceil(count / limit) : 1;

  return {
    bingoCards: rows as BingoCardAttributes[],
    total: count,
    pageNumber: isAdmin ? (pageNumber || 1) : 1,
    pageSize: isAdmin ? (limit || count) : count,
    totalPages,
  };
};

export const getBingoCardsByIds = async (ids: string[]) => {
  const bingoCards = await BingoCard.findAll({
    where: {
      id: ids,
    },
  });

  return bingoCards;
};

export const createBingoCard = async (
  bingoCard: BingoCardCreationAttributes
) => {
  const newBingoCard = await BingoCard.create(bingoCard);
  return newBingoCard;
};

export const deleteBingoCard = async (id: string) => {
  const deletedBingoCard = await BingoCard.destroy({ where: { id } });
  return deletedBingoCard;
};
