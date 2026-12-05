import { TaskStatus } from '@prisma/client';
import { z } from 'zod';

export const taskIdParamSchema = z.object({
  id: z.string().trim().min(1, 'Task id is required'),
});

export const listTasksQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  projectId: z.string().trim().min(1).optional(),
  status: z.nativeEnum(TaskStatus).optional(),
  assigneeId: z.string().trim().min(1).optional(),
});

export const createTaskSchema = z.object({
  projectId: z.string().trim().min(1, 'projectId is required'),
  title: z.string().trim().min(1, 'Title is required').max(200, 'Title must be at most 200 characters'),
  status: z.nativeEnum(TaskStatus).default(TaskStatus.TODO),
  assigneeId: z.string().trim().min(1).nullable().optional(),
});

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    status: z.nativeEnum(TaskStatus).optional(),
    assigneeId: z.string().trim().min(1).nullable().optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.status !== undefined ||
      data.assigneeId !== undefined,
    { message: 'At least one field (title, status, or assigneeId) must be provided' }
  );

export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
