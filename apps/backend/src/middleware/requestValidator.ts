import { NextFunction, Request, Response } from "express";
import { Schema } from "joi";

export interface ValidationError extends Error {
  isJoi: boolean;
  details: Array<{
    path: (string | number)[];
    message: string;
  }>;
}

const requestValidator = {
  body: (schema: Schema) => {
    return (req: Request, _res: Response, next: NextFunction) => {
      const { error } = schema.validate(req.body, { abortEarly: false });

      if (error) {
        const validationError = new Error(
          "Validation failed"
        ) as ValidationError;
        validationError.isJoi = true;
        validationError.details = error.details.map((detail) => ({
          path: detail.path,
          message: detail.message,
        }));

        return next(validationError);
      }

      next();
    };
  },
  query: (schema: Schema) => {
    return (req: Request, _res: Response, next: NextFunction) => {
      const { error } = schema.validate(req.query, { abortEarly: false });

      if (error) {
        const validationError = new Error(
          "Validation failed"
        ) as ValidationError;
        validationError.isJoi = true;
        validationError.details = error.details.map((detail) => ({
          path: detail.path,
          message: detail.message,
        }));

        return next(validationError);
      }

      next();
    };
  },
  params: (schema: Schema) => {
    return (req: Request, _res: Response, next: NextFunction) => {
      const { error } = schema.validate(req.params, { abortEarly: false });
      if (error) {
        return next(error);
      }
      next();
    };
  },
};

export default requestValidator;
