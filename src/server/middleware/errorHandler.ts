import type { Request, Response, NextFunction, ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const errObj = (err && typeof err === "object" ? err : {}) as {
    status?: unknown;
    message?: unknown;
    stack?: unknown;
  };
  const status = typeof errObj.status === "number" ? errObj.status : 500;
  const message = typeof errObj.message === "string" && errObj.message ? errObj.message : "Internal server error";

  console.error(`[Server Error] [Status ${status}]:`, err);

  if (!res.headersSent) {
    res.status(status).json({
      error: message,
      details: process.env.NODE_ENV !== "production" && typeof errObj.stack === "string" ? errObj.stack : undefined,
    });
  }
};
