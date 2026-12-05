import jwt, { SignOptions } from 'jsonwebtoken';
import { Role } from '@prisma/client';
import { z } from 'zod';
import { env } from '../config/env';

export interface JwtPayload {
  sub: string;
  role: Role;
  tenantId: string | null;
}

const jwtPayloadSchema = z.object({
  sub: z.string().min(1),
  role: z.nativeEnum(Role),
  tenantId: z.string().min(1).nullable(),
});

export function signToken(payload: JwtPayload): string {
  const expiresIn = env.JWT_EXPIRES_IN as Exclude<SignOptions['expiresIn'], undefined>;
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn });
}

export function verifyToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET);
  // Validate the decoded payload shape at runtime rather than trusting a type cast.
  return jwtPayloadSchema.parse(decoded);
}
