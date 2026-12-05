import { prisma } from '../config/prisma';

/**
 * Creates a tenant-scoped Prisma Client for Project and Task.
 *
 * How it works:
 *   Uses Prisma's `$extends({ query })` hook to automatically inject `tenantId`
 *   into reads, updates, deletes, and creates for tenant-scoped models.
 *
 * Why `tenantId` comes only from the verified JWT (never from the client):
 *   Even if a controller or service forgets to pass `tenantId`, this extension
 *   enforces tenant isolation at the ORM boundary.
 *
 * Why `User` is excluded:
 *   User queries are scoped explicitly with `tenantId` in the users service,
 *   and SUPER_ADMIN users have `tenantId = null`.
 *
 * Limits:
 *   - Raw queries (`$queryRaw` / `$executeRaw`) bypass this extension.
 *   - Nested writes and relation filters are not rewritten; services must not
 *     rely on them for tenant safety.
 *   - Models outside `project` and `task` are not scoped.
 */

// Narrow helper types for Prisma query extension args so we avoid `any`
// while keeping the extension readable.
type WhereClause = Record<string, unknown>;
type QueryArgs = {
  where?: WhereClause;
  data?: Record<string, unknown> | Array<Record<string, unknown>>;
};
type QueryFn = (args: unknown) => Promise<unknown>;

function mergeTenantWhere(existingWhere: WhereClause | undefined, tenantId: string): WhereClause {
  if (!existingWhere) {
    return { tenantId };
  }
  // AND-safe merge ensures a caller's OR/where conditions cannot bypass tenantId.
  return {
    AND: [existingWhere, { tenantId }],
  };
}

function createModelExtension(tenantId: string) {
  return {
    async findFirst({ args, query }: { args: QueryArgs; query: QueryFn }) {
      args.where = mergeTenantWhere(args.where, tenantId);
      return query(args);
    },
    async findFirstOrThrow({ args, query }: { args: QueryArgs; query: QueryFn }) {
      args.where = mergeTenantWhere(args.where, tenantId);
      return query(args);
    },
    async findMany({ args, query }: { args: QueryArgs; query: QueryFn }) {
      args.where = mergeTenantWhere(args.where, tenantId);
      return query(args);
    },
    async count({ args, query }: { args: QueryArgs; query: QueryFn }) {
      args.where = mergeTenantWhere(args.where, tenantId);
      return query(args);
    },
    async aggregate({ args, query }: { args: QueryArgs; query: QueryFn }) {
      args.where = mergeTenantWhere(args.where, tenantId);
      return query(args);
    },
    async groupBy({ args, query }: { args: QueryArgs; query: QueryFn }) {
      args.where = mergeTenantWhere(args.where, tenantId);
      return query(args);
    },
    async updateMany({ args, query }: { args: QueryArgs; query: QueryFn }) {
      args.where = mergeTenantWhere(args.where, tenantId);
      return query(args);
    },
    async deleteMany({ args, query }: { args: QueryArgs; query: QueryFn }) {
      args.where = mergeTenantWhere(args.where, tenantId);
      return query(args);
    },
    // Prisma 6 supports extending unique `where` with additional scalar filters.
    async findUnique({ args, query }: { args: QueryArgs; query: QueryFn }) {
      args.where = { ...args.where, tenantId };
      return query(args);
    },
    async findUniqueOrThrow({ args, query }: { args: QueryArgs; query: QueryFn }) {
      args.where = { ...args.where, tenantId };
      return query(args);
    },
    async update({ args, query }: { args: QueryArgs; query: QueryFn }) {
      args.where = { ...args.where, tenantId };
      return query(args);
    },
    async delete({ args, query }: { args: QueryArgs; query: QueryFn }) {
      args.where = { ...args.where, tenantId };
      return query(args);
    },
    async create({ args, query }: { args: QueryArgs; query: QueryFn }) {
      const data = (args.data ?? {}) as Record<string, unknown>;
      args.data = { ...data, tenantId };
      return query(args);
    },
    async createMany({ args, query }: { args: QueryArgs; query: QueryFn }) {
      const items = Array.isArray(args.data) ? args.data : [args.data ?? {}];
      args.data = items.map((item) => ({ ...item, tenantId }));
      return query(args);
    },
    async createManyAndReturn({ args, query }: { args: QueryArgs; query: QueryFn }) {
      const items = Array.isArray(args.data) ? args.data : [args.data ?? {}];
      args.data = items.map((item) => ({ ...item, tenantId }));
      return query(args);
    },
    async upsert(): Promise<never> {
      // Disallowed to keep tenant scoping simple and safe across create/update branches.
      throw new Error('upsert is not supported on tenant-scoped models');
    },
  };
}

export function getTenantDb(tenantId: string) {
  const extension = createModelExtension(tenantId);
  return prisma.$extends({
    query: {
      project: extension,
      task: extension,
    },
  });
}

export type TenantDb = ReturnType<typeof getTenantDb>;
