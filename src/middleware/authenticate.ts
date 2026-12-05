import { NextFunction, Request, Response } from 'express';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { verifyToken } from '../utils/jwt';

export const authenticate = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw AppError.unauthorized('Missing or invalid authorization header');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw AppError.unauthorized('Missing or invalid authorization header');
    }

    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      throw AppError.unauthorized('Invalid or expired token');
    }

    // Load the user from DB so deactivation or role changes take effect immediately.
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, tenantId: true, isActive: true },
    });

    if (!user || !user.isActive) {
      throw AppError.unauthorized('User not found or inactive');
    }

    // Reject if the user was moved to another tenant or the token was tampered with.
    if (user.tenantId !== payload.tenantId) {
      throw AppError.unauthorized('Token tenant mismatch');
    }

    req.user = {
      id: user.id,
      role: user.role,
      tenantId: user.tenantId,
    };

    next();
  }
);
