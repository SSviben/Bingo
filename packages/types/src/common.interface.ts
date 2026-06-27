import { Role } from "./user.interface";

//
export interface IBase {
  id?: string;
  [key: string]: unknown;
}

// NOTE: The backend-only `AuthRequest` (extends express.Request) is NOT here.
// It lives in apps/backend/src/interfaces/common.interface.ts because it couples
// to Express, which this shared package must not depend on.

// API Response interfaces
export interface ApiResponse<T extends IBase> {
  message: string;
  data?: T;
  error?: {
    message: string;
    statusCode: number;
    stack?: string;
  };
}

// Pagination interfaces
export interface PaginationParams {
  page?: number;
  limit?: number;
  offset?: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

// Filter interfaces
export interface BaseFilters extends PaginationParams {
  search?: string;
  sortBy?: string;
  sortOrder?: "ASC" | "DESC";
}

// Database transaction interface
export interface TransactionOptions {
  isolationLevel?: string;
  timeout?: number;
}

// JWT payload interface
export interface JwtPayload {
  id: string;
  email: string;
  role: Role;
}
