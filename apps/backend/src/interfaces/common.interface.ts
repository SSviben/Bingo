// Re-exports the shared common types (IBase, ApiResponse, pagination, JwtPayload, …)
// and adds the backend-only AuthRequest, which extends express.Request — that coupling
// is exactly why AuthRequest cannot live in the framework-agnostic @healthbingo/types.
import { Request } from 'express';
import { UserResponse } from '@healthbingo/types';

export * from '@healthbingo/types';

// Extended Request interface for authenticated routes
export interface AuthRequest extends Request {
  user?: UserResponse;
}
