import { NextFunction, Response } from 'express';
import { BingoCardType, Role } from '../interfaces';
import { AuthRequest } from '../interfaces/common.interface';
import {
  createBingoCard as createBingoCardService,
  deleteBingoCard,
  getBingoCards as getBingoCardsService,
} from '../services/database.service';
import { AppError } from '../utils/error';

// Get bingo cards
export const getBingoCards = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { category_id } = req.query;
    const sort = req.query['sort'] as string | undefined;
    const descParam = req.query['desc'];
    const desc =
      typeof descParam === 'string'
        ? descParam === 'true' || descParam === '1'
        : Boolean(descParam);
    const pageNumberParam = req.query['pageNumber'];
    const pageNumber = pageNumberParam
      ? parseInt(pageNumberParam as string, 10)
      : undefined;
    const pageSizeParam = req.query['pageSize'];
    const pageSize = pageSizeParam
      ? parseInt(pageSizeParam as string, 10)
      : undefined;
    const searchTerm = req.query['searchTerm'] as string | undefined;

    const userId = req.user?.id || '';
    const userRole = req.user?.role;
    const isAdmin = userRole === Role.ADMIN;

    const queryParams: {
      sort?: string;
      desc?: boolean;
      pageNumber?: number;
      pageSize?: number;
      searchTerm?: string;
    } = {};

    if (sort) queryParams.sort = sort;
    if (desc !== undefined) queryParams.desc = desc;
    if (pageNumber !== undefined && !isNaN(pageNumber)) {
      queryParams.pageNumber = pageNumber;
    }
    if (pageSize !== undefined && !isNaN(pageSize)) {
      queryParams.pageSize = pageSize;
    }
    if (searchTerm) queryParams.searchTerm = searchTerm;

    const result = await getBingoCardsService(
      category_id ? [category_id as string] : [],
      userId,
      isAdmin,
      queryParams
    );

    res.status(200).json({
      message: 'Bingo cards fetched successfully',
      data: {
        bingoCards: result.bingoCards,
        pagination: {
          total: result.total,
          pageNumber: result.pageNumber,
          pageSize: result.pageSize,
          totalPages: result.totalPages,
        },
      },
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Create a bingo card
export const createBingoCard = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user?.id || '';
    const { name, color, category_ids, font_color, font_name } = req.body;
    const bingoCard = await createBingoCardService({
      name,
      color,
      category_ids,
      type: BingoCardType.DEFAULT,
      created_by: userId,
      font_color: font_color,
      font_name: font_name,
    });
    res.status(200).json({
      message: 'Bingo card created successfully',
      data: bingoCard,
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};

// Delete a bingo card by id
export const deleteBingoCardById = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { id } = req.params;
    await deleteBingoCard(id as string);
    res.status(200).json({
      message: 'Bingo card deleted successfully',
    });
  } catch (error) {
    next(new AppError(error as Error, 500));
  }
};
