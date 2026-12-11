import rateLimit from "express-rate-limit";
import { env } from "../config";

export const rateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMaxRequests,
  message: {
    error: {
      message: "Too many requests from this IP, please try again later.",
      statusCode: 429,
    },
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: req => req.path.startsWith("/api/blog/media/"),
});
