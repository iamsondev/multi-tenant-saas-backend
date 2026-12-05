import { Prisma, TaskStatus } from '@prisma/client';
import { AppError } from '../../utils/AppError';
import { TenantDb } from '../../utils/tenantDb';
import {
  CreateProjectInput,
  ListProjectsQuery,
  UpdateProjectInput,
} from './projects.schema';

// Prefix cells starting with =, +, -, or @ with a single quote to prevent
// spreadsheet formula injection when the CSV is opened in Excel or Google Sheets.
function escapeCsvCell(value: string): string {
  const safeValue = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }
  return safeValue;
}

export async function listProjects(db: TenantDb, query: ListProjectsQuery) {
  const { page, limit, search } = query;
  const skip = (page - 1) * limit;

  const where: Prisma.ProjectWhereInput = {};
  if (search) {
    where.name = { contains: search, mode: 'insensitive' };
  }

  const [projects, total] = await Promise.all([
    db.project.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { tasks: true } },
      },
    }),
    db.project.count({ where }),
  ]);

  return {
    items: projects.map((p) => ({
      id: p.id,
      tenantId: p.tenantId,
      name: p.name,
      description: p.description,
      createdById: p.createdById,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      taskCount: p._count.tasks,
    })),
    meta: { page, limit, total },
  };
}

export async function getProjectById(db: TenantDb, id: string) {
  const project = await db.project.findFirst({
    where: { id },
    include: {
      _count: { select: { tasks: true } },
    },
  });

  if (!project) {
    throw AppError.notFound('Project not found');
  }

  return {
    id: project.id,
    tenantId: project.tenantId,
    name: project.name,
    description: project.description,
    createdById: project.createdById,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    taskCount: project._count.tasks,
  };
}

export async function createProject(
  db: TenantDb,
  createdById: string,
  input: CreateProjectInput
) {
  // tenantId is injected automatically by req.db (getTenantDb).
  return db.project.create({
    data: {
      name: input.name,
      description: input.description ?? null,
      createdById,
    } as Prisma.ProjectUncheckedCreateInput,
  });
}

export async function updateProject(
  db: TenantDb,
  id: string,
  input: UpdateProjectInput
) {
  const existing = await db.project.findFirst({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw AppError.notFound('Project not found');
  }

  return db.project.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
    },
  });
}

export async function deleteProject(db: TenantDb, id: string): Promise<void> {
  const existing = await db.project.findFirst({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw AppError.notFound('Project not found');
  }

  // Child tasks are deleted automatically by the database ON DELETE CASCADE constraint.
  await db.project.delete({
    where: { id },
  });
}

export async function getProjectStats(db: TenantDb) {
  const [totalProjects, totalTasks, grouped] = await Promise.all([
    db.project.count(),
    db.task.count(),
    db.task.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
  ]);

  const tasksByStatus: Record<TaskStatus, number> = {
    TODO: 0,
    IN_PROGRESS: 0,
    DONE: 0,
  };

  for (const row of grouped) {
    tasksByStatus[row.status] = row._count._all;
  }

  return {
    totalProjects,
    totalTasks,
    tasksByStatus,
  };
}

export async function exportProjectsCsv(db: TenantDb): Promise<string> {
  const projects = await db.project.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      _count: { select: { tasks: true } },
    },
  });

  const header = 'id,name,description,createdAt,taskCount';
  const rows = projects.map((p) =>
    [
      escapeCsvCell(p.id),
      escapeCsvCell(p.name),
      escapeCsvCell(p.description ?? ''),
      escapeCsvCell(p.createdAt.toISOString()),
      escapeCsvCell(String(p._count.tasks)),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}
