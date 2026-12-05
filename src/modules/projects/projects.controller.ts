import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  CreateProjectInput,
  ListProjectsQuery,
  UpdateProjectInput,
} from './projects.schema';
import * as projectsService from './projects.service';

export const listProjectsController = asyncHandler(async (req: Request, res: Response) => {
  const result = await projectsService.listProjects(
    req.db!,
    req.query as unknown as ListProjectsQuery
  );
  res.json({ success: true, data: result.items, meta: result.meta });
});

export const getProjectController = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectsService.getProjectById(req.db!, req.params.id as string);
  res.json({ success: true, data: project });
});

export const createProjectController = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectsService.createProject(
    req.db!,
    req.user!.id,
    req.body as CreateProjectInput
  );
  res.status(201).json({ success: true, data: project });
});

export const updateProjectController = asyncHandler(async (req: Request, res: Response) => {
  const project = await projectsService.updateProject(
    req.db!,
    req.params.id as string,
    req.body as UpdateProjectInput
  );
  res.json({ success: true, data: project });
});

export const deleteProjectController = asyncHandler(async (req: Request, res: Response) => {
  await projectsService.deleteProject(req.db!, req.params.id as string);
  res.json({ success: true, data: { deleted: true } });
});

export const getProjectStatsController = asyncHandler(async (req: Request, res: Response) => {
  const stats = await projectsService.getProjectStats(req.db!);
  res.json({ success: true, data: stats });
});

export const exportProjectsCsvController = asyncHandler(async (req: Request, res: Response) => {
  const csv = await projectsService.exportProjectsCsv(req.db!);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="projects-${req.tenant!.slug}.csv"`
  );
  res.send(csv);
});
