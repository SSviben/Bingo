import { UniqueConstraintError, ValidationError } from "sequelize";

export class BasicError extends Error {
  public statusCode: number;
  public isOperational: boolean;

  constructor(message: string, statusCode: number = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

export class AppError extends BasicError {
  constructor(error: Error, statusCode: number = 500) {
    if (error instanceof UniqueConstraintError) {
      const field = Object.keys(error.fields as Record<string, string>).join(
        " "
      );
      super(`${field} already exist`, 409);
    } else if (error instanceof ValidationError) {
      super(error.message, 400);
    } else {
      super(error.message, statusCode);
    }
  }
}
