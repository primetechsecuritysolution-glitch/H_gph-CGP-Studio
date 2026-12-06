import type { NextFunction, Request, Response } from "express";

export function apiJsonErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err && typeof err === "object" && "status" in err) {
    const status = Number((err as { status?: number }).status) || 400;
    const message =
      err instanceof Error ? err.message : "Invalid JSON request body.";
    if (req.path.startsWith("/api/")) {
      res.status(status).json({ error: message, code: "BAD_REQUEST" });
      return;
    }
  }
  next(err);
}
