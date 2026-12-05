import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { CreateTaskInput, ListTasksQuery, UpdateTaskInput } from './tasks.schema';
import * as tasksService from './tasks.service';

export const listTasksController = asyncHandler(async (req: Request, res: Response) => {
  const result = await tasksService.listTasks(
    req.db!,
    req.query as unknown as ListTasksQuery
  );
  res.json({ success: true, data: result.items, meta: result.meta });
});

export const getTaskController = asyncHandler(async (req: Request, res: Response) => {
  const task = await tasksService.getTaskById(req.db!, req.params.id as string);
  res.json({ success: true, data: task });
});

export const createTaskController = asyncHandler(async (req: Request, res: Response) => {
  const task = await tasksService.createTask(
    req.db!,
    req.tenantId!,
    req.body as CreateTaskInput
  );
  res.status(201).json({ success: true, data: task });
});

export const updateTaskController = asyncHandler(async (req: Request, res: Response) => {
  const task = await tasksService.updateTask(
    req.db!,
    req.tenantId!,
    req.params.id as string,
    req.body as UpdateTaskInput
  );
  res.json({ success: true, data: task });
});

export const deleteTaskController = asyncHandler(async (req: Request, res: Response) => {
  await tasksService.deleteTask(req.db!, req.params.id as string);
  res.json({ success: true, data: { deleted: true } });
});
