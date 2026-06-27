// Barrel for backend interfaces.
// Domain types/enums/constants come from the shared package; AuthRequest is backend-only
// (it couples to express and therefore cannot live in @healthbingo/types).
import { Request } from 'express';
import { UserResponse } from '@healthbingo/types';

export * from '@healthbingo/types';

export interface AuthRequest extends Request {
  user?: UserResponse;
}
