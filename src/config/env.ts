import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('1d'),
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGINS: z.string().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const invalidVars = parsed.error.issues.map((issue) => {
    const key = issue.path.join('.') || 'unknown';
    return `- ${key}: ${issue.message}`;
  });
  console.error('Invalid environment configuration:\n' + invalidVars.join('\n'));
  process.exit(1);
}

const corsOriginsList = parsed.data.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0);

export const env = {
  ...parsed.data,
  corsOrigins: corsOriginsList,
};
