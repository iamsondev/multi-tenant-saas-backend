import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/AppError';
import { TenantDb } from '../../utils/tenantDb';
import { CreateTaskInput, ListTasksQuery, UpdateTaskInput } from './tasks.schema';

// The database cannot enforce same-tenant assignees via a composite FK because
// onDelete: SetNull would try to null the required tenantId column.
// Therefore, this service-layer check is the enforcement.
async function ensureSameTenantActiveAssignee(
  tenantId: string,
  assigneeId: string
): Promise<void> {
  const user = await prisma.user.findFirst({
    where: {
      id: assigneeId,
      tenantId,
      isActive: true,
    },
    select: { id: true },
  });

  if (!user) {
    throw AppError.badRequest(
      'Assignee must be an active user of this tenant',
      'INVALID_ASSIGNEE'
    );
  }
}

const taskInclude = {
  project: { select: { id: true, name: true } },
  assignee: { select: { id: true, name: true } },
} satisfies Prisma.TaskInclude;

export async function listTasks(db: TenantDb, query: ListTasksQuery) {
  const { page, limit, projectId, status, assigneeId } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.TaskWhereInput = {};
  if (projectId !== undefined) {
    where.projectId = projectId;
  }
  if (status !== undefined) {
    where.status = status;
  }
  if (assigneeId !== undefined) {
    where.assigneeId = assigneeId;
  }

  const [items, total] = await Promise.all([
    db.task.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: taskInclude,
    }),
    db.task.count({ where }),
  ]);

  return {
    items,
    meta: { page, limit, total },
  };
}

export async function getTaskById(db: TenantDb, id: string) {
  const task = await db.task.findFirst({
    where: { id },
    include: taskInclude,
  });

  if (!task) {
    throw AppError.notFound('Task not found');
  }

  return task;
}

export async function createTask(
  db: TenantDb,
  tenantId: string,
  input: CreateTaskInput
) {
  const project = await db.project.findFirst({
    where: { id: input.projectId },
    select: { id: true },
  });

  if (!project) {
    throw AppError.notFound('Project not found');
  }

  if (input.assigneeId) {
    await ensureSameTenantActiveAssignee(tenantId, input.assigneeId);
  }

  return db.task.create({
    data: {
      projectId: input.projectId,
      title: input.title,
      status: input.status,
      assigneeId: input.assigneeId ?? null,
    } as Prisma.TaskUncheckedCreateInput,
    include: taskInclude,
  });
}

export async function updateTask(
  db: TenantDb,
  tenantId: string,
  id: string,
  input: UpdateTaskInput
) {
  const existing = await db.task.findFirst({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw AppError.notFound('Task not found');
  }

  if (input.assigneeId) {
    await ensureSameTenantActiveAssignee(tenantId, input.assigneeId);
  }

  return db.task.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId } : {}),
    },
    include: taskInclude,
  });
}

export async function deleteTask(db: TenantDb, id: string): Promise<void> {
  const existing = await db.task.findFirst({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw AppError.notFound('Task not found');
  }

  await db.task.delete({
    where: { id },
  });
}
