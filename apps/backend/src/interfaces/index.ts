// Barrel for backend interfaces.
// Domain types/enums/constants come from the shared package; AuthRequest is backend-only
// (it couples to express and therefore cannot live in @healthbingo/domain).
import { Request } from 'express';
import { UserResponse } from '@healthbingo/domain';

export * from '@healthbingo/domain';

export interface AuthRequest extends Request {
  user?: UserResponse;
}
