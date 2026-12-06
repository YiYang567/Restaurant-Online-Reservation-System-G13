import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";

export function createStaffAuthMiddleware(
  expectedToken: string,
): RequestHandler {
  return (req, res, next) => {
    const authorization = req.get("authorization");

    if (!authorization) {
      res.status(401).json({
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required",
          details: [],
        },
      });
      return;
    }

    const match = authorization.match(/^Bearer\s+(\S+)$/i);
    const providedTokenValue = match?.[1];

    if (!providedTokenValue) {
      res.status(401).json({
        error: {
          code: "UNAUTHORIZED",
          message: "Authentication required",
          details: [],
        },
      });
      return;
    }

    const providedToken = Buffer.from(providedTokenValue, "utf8");
    const expectedTokenBuffer = Buffer.from(expectedToken, "utf8");

    const isValid =
      providedToken.length === expectedTokenBuffer.length &&
      timingSafeEqual(providedToken, expectedTokenBuffer);

    if (!isValid) {
      res.status(403).json({
        error: {
          code: "FORBIDDEN",
          message: "Access denied",
          details: [],
        },
      });
      return;
    }

    next();
  };
}
