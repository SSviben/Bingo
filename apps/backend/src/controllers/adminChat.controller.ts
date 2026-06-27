import { NextFunction, Response } from 'express';
import { AuthRequest } from '../interfaces';
import { executeAdminChat } from '../services/adminChat.service';
import { AppError } from '../utils/error';

export const sendAdminChatMessage = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { messages } = req.body as { messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> };

    const response = await executeAdminChat({ messages });

    res.status(200).json({
      message: 'Admin chat response generated',
      data: response,
    });
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    next(new AppError(error as Error, 500));
  }
};
