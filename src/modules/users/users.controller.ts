import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { CreateUserInput, ListUsersQuery, UpdateUserInput } from './users.schema';
import * as usersService from './users.service';

export const listUsersController = asyncHandler(async (req: Request, res: Response) => {
  const result = await usersService.listUsers(
    req.tenantId!,
    req.query as unknown as ListUsersQuery
  );
  res.json({ success: true, data: result.items, meta: result.meta });
});

export const createUserController = asyncHandler(async (req: Request, res: Response) => {
  const user = await usersService.createUser(req.tenantId!, req.body as CreateUserInput);
  res.status(201).json({ success: true, data: user });
});

export const updateUserController = asyncHandler(async (req: Request, res: Response) => {
  const user = await usersService.updateUser(
    req.tenantId!,
    req.params.id as string,
    req.user!.id,
    req.body as UpdateUserInput
  );
  res.json({ success: true, data: user });
});

export const deleteUserController = asyncHandler(async (req: Request, res: Response) => {
  await usersService.deleteUser(req.tenantId!, req.params.id as string, req.user!.id);
  res.json({ success: true, data: { deleted: true } });
});
