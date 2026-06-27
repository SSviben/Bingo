// Barrel for backend interfaces.
// Domain types/enums/constants come from the shared package; AuthRequest is backend-only
// (it couples to express and therefore cannot live in @healthbingo/types).
export * from '@healthbingo/types';
export type { AuthRequest } from './common.interface';
