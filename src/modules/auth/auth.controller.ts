import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { LoginInput } from './auth.schema';
import * as authService from './auth.service';

export const loginController = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.login(req.body as LoginInput);
  res.json({
    success: true,
    data: result,
  });
});

export const getMeController = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.getMe(req.user!.id);
  res.json({
    success: true,
    data: result,
  });
});
