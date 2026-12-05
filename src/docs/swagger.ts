import { JsonObject } from 'swagger-ui-express';

const errorRef = { $ref: '#/components/schemas/ErrorResponse' };

const tenantHeaderRef = { $ref: '#/components/parameters/TenantIdHeader' };
const pageParamRef = { $ref: '#/components/parameters/PageParam' };
const limitParamRef = { $ref: '#/components/parameters/LimitParam' };

const commonAuthResponses = {
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { $ref: '#/components/responses/Forbidden' },
};

export const swaggerSpec: JsonObject = {
  openapi: '3.0.3',
  info: {
    title: 'Multi-Tenant SaaS Core API',
    version: '1.0.0',
    description:
      'Backend API for a Multi-Tenant SaaS Core application. ' +
      'Tenant identity is derived strictly from the verified JWT (never from request body/query). ' +
      'SUPER_ADMIN users have no tenant and act inside a tenant via the X-Tenant-ID header (forbidden for other roles). ' +
      'Records belonging to another tenant return 404 to avoid leaking existence. ' +
      'Tenant routes are dynamically gated by the subscription plan features.',
  },
  servers: [
    {
      url: '/',
      description: 'Current server',
    },
  ],
  tags: [
    { name: 'Health', description: 'Service health check' },
    { name: 'Auth', description: 'Authentication and current user context' },
    { name: 'Super Admin', description: 'Global platform management (SUPER_ADMIN only)' },
    { name: 'Users', description: 'Tenant user management (TENANT_ADMIN, SUPER_ADMIN)' },
    { name: 'Projects', description: 'Tenant-scoped projects, analytics, and CSV export' },
    { name: 'Tasks', description: 'Tenant-scoped tasks' },
  ],
  security: [{ bearerAuth: [] }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    parameters: {
      TenantIdHeader: {
        name: 'X-Tenant-ID',
        in: 'header',
        required: false,
        schema: { type: 'string' },
        description:
          'Only for SUPER_ADMIN acting inside a tenant. Any other role sending it gets 403.',
      },
      PageParam: {
        name: 'page',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 1, default: 1 },
      },
      LimitParam: {
        name: 'limit',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              message: { type: 'string', example: 'Validation failed' },
              details: { nullable: true, example: null },
            },
          },
        },
      },
      PaginationMeta: {
        type: 'object',
        properties: {
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 20 },
          total: { type: 'integer', example: 42 },
        },
      },
      Feature: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          key: { type: 'string', example: 'projects' },
          name: { type: 'string', example: 'Projects' },
        },
      },
      PlanFeature: {
        type: 'object',
        properties: {
          key: { type: 'string', example: 'projects' },
          name: { type: 'string', example: 'Projects' },
          enabled: { type: 'boolean', example: true },
        },
      },
      Plan: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Pro' },
          priceCents: { type: 'integer', example: 2900 },
          tenantCount: { type: 'integer', example: 1 },
          features: {
            type: 'array',
            items: { $ref: '#/components/schemas/PlanFeature' },
          },
        },
      },
      Tenant: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Acme Corp' },
          slug: { type: 'string', example: 'acme' },
          isActive: { type: 'boolean', example: true },
          createdAt: { type: 'string', format: 'date-time' },
          plan: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              name: { type: 'string', example: 'Basic' },
            },
          },
          userCount: { type: 'integer', example: 2 },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Acme Admin' },
          email: { type: 'string', format: 'email', example: 'admin@acme.test' },
          role: { type: 'string', enum: ['SUPER_ADMIN', 'TENANT_ADMIN', 'TENANT_USER'] },
          isActive: { type: 'boolean', example: true },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      Project: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          tenantId: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Acme Website Redesign' },
          description: { type: 'string', nullable: true },
          createdById: { type: 'string', format: 'uuid' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
          taskCount: { type: 'integer', example: 3 },
        },
      },
      Task: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          tenantId: { type: 'string', format: 'uuid' },
          projectId: { type: 'string', format: 'uuid' },
          title: { type: 'string', example: 'Build new hero section' },
          status: { type: 'string', enum: ['TODO', 'IN_PROGRESS', 'DONE'] },
          assigneeId: { type: 'string', format: 'uuid', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
          project: {
            type: 'object',
            properties: {
              id: { type: 'string', format: 'uuid' },
              name: { type: 'string' },
            },
          },
          assignee: {
            type: 'object',
            nullable: true,
            properties: {
              id: { type: 'string', format: 'uuid' },
              name: { type: 'string' },
            },
          },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email', example: 'admin@acme.test' },
          password: { type: 'string', example: 'ChangeMe123!' },
          tenantSlug: { type: 'string', example: 'acme' },
        },
      },
      FeatureToggleItem: {
        type: 'object',
        required: ['featureKey', 'enabled'],
        properties: {
          featureKey: { type: 'string', example: 'analytics' },
          enabled: { type: 'boolean', example: true },
        },
      },
      CreatePlanRequest: {
        type: 'object',
        required: ['name', 'priceCents'],
        properties: {
          name: { type: 'string', example: 'Enterprise' },
          priceCents: { type: 'integer', minimum: 0, example: 9900 },
          features: {
            type: 'array',
            items: { $ref: '#/components/schemas/FeatureToggleItem' },
          },
        },
      },
      UpdatePlanRequest: {
        type: 'object',
        properties: {
          name: { type: 'string', example: 'Pro Plus' },
          priceCents: { type: 'integer', minimum: 0, example: 3900 },
        },
      },
      CreateTenantRequest: {
        type: 'object',
        required: ['name', 'slug', 'planId'],
        properties: {
          name: { type: 'string', example: 'Initech LLC' },
          slug: { type: 'string', example: 'initech' },
          planId: { type: 'string', format: 'uuid' },
          admin: {
            type: 'object',
            required: ['name', 'email', 'password'],
            properties: {
              name: { type: 'string', example: 'Initech Admin' },
              email: { type: 'string', format: 'email', example: 'admin@initech.test' },
              password: { type: 'string', minLength: 8, example: 'ChangeMe123!' },
            },
          },
        },
      },
      UpdateTenantRequest: {
        type: 'object',
        properties: {
          name: { type: 'string', example: 'Acme Corp Updated' },
          planId: { type: 'string', format: 'uuid' },
          isActive: { type: 'boolean', example: true },
        },
      },
      CreateUserRequest: {
        type: 'object',
        required: ['name', 'email', 'password', 'role'],
        properties: {
          name: { type: 'string', example: 'Jane Doe' },
          email: { type: 'string', format: 'email', example: 'jane@acme.test' },
          password: { type: 'string', minLength: 8, example: 'ChangeMe123!' },
          role: { type: 'string', enum: ['TENANT_ADMIN', 'TENANT_USER'] },
        },
      },
      UpdateUserRequest: {
        type: 'object',
        properties: {
          name: { type: 'string', example: 'Jane Smith' },
          role: { type: 'string', enum: ['TENANT_ADMIN', 'TENANT_USER'] },
          isActive: { type: 'boolean', example: true },
          password: { type: 'string', minLength: 8, example: 'ChangeMe123!' },
        },
      },
      CreateProjectRequest: {
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string', example: 'Q1 Launch' },
          description: { type: 'string', example: 'Customer portal rollout' },
        },
      },
      UpdateProjectRequest: {
        type: 'object',
        properties: {
          name: { type: 'string', example: 'Q1 Launch v2' },
          description: { type: 'string', nullable: true, example: 'Updated scope' },
        },
      },
      CreateTaskRequest: {
        type: 'object',
        required: ['projectId', 'title'],
        properties: {
          projectId: { type: 'string', format: 'uuid' },
          title: { type: 'string', example: 'Set up staging environment' },
          status: { type: 'string', enum: ['TODO', 'IN_PROGRESS', 'DONE'], default: 'TODO' },
          assigneeId: { type: 'string', format: 'uuid', nullable: true },
        },
      },
      UpdateTaskRequest: {
        type: 'object',
        properties: {
          title: { type: 'string', example: 'Set up production environment' },
          status: { type: 'string', enum: ['TODO', 'IN_PROGRESS', 'DONE'] },
          assigneeId: { type: 'string', format: 'uuid', nullable: true },
        },
      },
    },
    responses: {
      ValidationError: {
        description: 'Validation failed',
        content: { 'application/json': { schema: errorRef } },
      },
      Unauthorized: {
        description: 'Missing, invalid, or expired token',
        content: { 'application/json': { schema: errorRef } },
      },
      Forbidden: {
        description: 'Insufficient role, inactive account/tenant, or disabled feature',
        content: { 'application/json': { schema: errorRef } },
      },
      NotFound: {
        description: 'Resource not found (or belongs to another tenant)',
        content: { 'application/json': { schema: errorRef } },
      },
      Conflict: {
        description: 'Duplicate resource or constraint conflict',
        content: { 'application/json': { schema: errorRef } },
      },
    },
  },
  paths: {
    // =========================================================================
    // HEALTH
    // =========================================================================
    '/api/health': {
      get: {
        tags: ['Health'],
        summary: 'Health check',
        description: 'Public endpoint returning server status and uptime.',
        security: [],
        responses: {
          '200': { description: 'Server is healthy' },
        },
      },
    },

    // =========================================================================
    // AUTH
    // =========================================================================
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Log in as a tenant user or Super Admin',
        description:
          'Public endpoint (rate-limited: 10 requests per 15 minutes). Tenant users must provide `tenantSlug`; SUPER_ADMIN logs in without `tenantSlug`.',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/LoginRequest' },
              examples: {
                tenantUser: {
                  summary: 'Tenant user (Acme Corp)',
                  value: {
                    email: 'admin@acme.test',
                    password: 'ChangeMe123!',
                    tenantSlug: 'acme',
                  },
                },
                superAdmin: {
                  summary: 'Super Admin (no tenantSlug)',
                  value: {
                    email: 'superadmin@platform.test',
                    password: 'ChangeMe123!',
                  },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'JWT token, user, and tenant info' },
          '400': { $ref: '#/components/responses/ValidationError' },
          '401': { $ref: '#/components/responses/Unauthorized' },
          '403': { $ref: '#/components/responses/Forbidden' },
        },
      },
    },
    '/api/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get current user, tenant, plan, and enabled features',
        description: 'Roles: any authenticated user. Returns enabled feature keys for the user’s tenant plan (or empty array for SUPER_ADMIN).',
        responses: {
          '200': { description: 'Current user context' },
          ...commonAuthResponses,
        },
      },
    },

    // =========================================================================
    // SUPER ADMIN
    // =========================================================================
    '/api/admin/plans': {
      get: {
        tags: ['Super Admin'],
        summary: 'List all subscription plans',
        description: 'Roles: SUPER_ADMIN.',
        responses: {
          '200': { description: 'List of plans with all features' },
          ...commonAuthResponses,
        },
      },
      post: {
        tags: ['Super Admin'],
        summary: 'Create a subscription plan',
        description: 'Roles: SUPER_ADMIN. Creates the plan and a PlanFeature row for every existing feature.',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/CreatePlanRequest' } },
          },
        },
        responses: {
          '201': { description: 'Plan created' },
          '400': { $ref: '#/components/responses/ValidationError' },
          '409': { $ref: '#/components/responses/Conflict' },
          ...commonAuthResponses,
        },
      },
    },
    '/api/admin/plans/{id}': {
      get: {
        tags: ['Super Admin'],
        summary: 'Get plan by ID',
        description: 'Roles: SUPER_ADMIN.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Plan details' },
          '404': { $ref: '#/components/responses/NotFound' },
          ...commonAuthResponses,
        },
      },
      patch: {
        tags: ['Super Admin'],
        summary: 'Update plan name or price',
        description: 'Roles: SUPER_ADMIN.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/UpdatePlanRequest' } },
          },
        },
        responses: {
          '200': { description: 'Plan updated' },
          '400': { $ref: '#/components/responses/ValidationError' },
          '404': { $ref: '#/components/responses/NotFound' },
          '409': { $ref: '#/components/responses/Conflict' },
          ...commonAuthResponses,
        },
      },
      delete: {
        tags: ['Super Admin'],
        summary: 'Delete a plan',
        description: 'Roles: SUPER_ADMIN. Blocked with 409 PLAN_IN_USE if any tenant uses it.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Plan deleted' },
          '404': { $ref: '#/components/responses/NotFound' },
          '409': { $ref: '#/components/responses/Conflict' },
          ...commonAuthResponses,
        },
      },
    },
    '/api/admin/plans/{id}/features': {
      put: {
        tags: ['Super Admin'],
        summary: 'Toggle features for a plan',
        description: 'Roles: SUPER_ADMIN. Upserts PlanFeature rows in a transaction and invalidates the feature cache.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'array',
                items: { $ref: '#/components/schemas/FeatureToggleItem' },
              },
              example: [
                { featureKey: 'analytics', enabled: true },
                { featureKey: 'export', enabled: false },
              ],
            },
          },
        },
        responses: {
          '200': { description: 'Updated plan with all features' },
          '400': { $ref: '#/components/responses/ValidationError' },
          '404': { $ref: '#/components/responses/NotFound' },
          ...commonAuthResponses,
        },
      },
    },
    '/api/admin/features': {
      get: {
        tags: ['Super Admin'],
        summary: 'List all platform features',
        description: 'Roles: SUPER_ADMIN.',
        responses: {
          '200': { description: 'List of features' },
          ...commonAuthResponses,
        },
      },
    },
    '/api/admin/tenants': {
      get: {
        tags: ['Super Admin'],
        summary: 'List tenants',
        description: 'Roles: SUPER_ADMIN.',
        parameters: [
          pageParamRef,
          limitParamRef,
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'isActive', in: 'query', schema: { type: 'boolean' } },
        ],
        responses: {
          '200': { description: 'Paginated list of tenants' },
          ...commonAuthResponses,
        },
      },
      post: {
        tags: ['Super Admin'],
        summary: 'Create a tenant (and optional initial TENANT_ADMIN)',
        description: 'Roles: SUPER_ADMIN.',
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/CreateTenantRequest' } },
          },
        },
        responses: {
          '201': { description: 'Tenant created' },
          '400': { $ref: '#/components/responses/ValidationError' },
          '409': { $ref: '#/components/responses/Conflict' },
          ...commonAuthResponses,
        },
      },
    },
    '/api/admin/tenants/{id}': {
      get: {
        tags: ['Super Admin'],
        summary: 'Get tenant by ID',
        description: 'Roles: SUPER_ADMIN.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Tenant details with plan and enabled features' },
          '404': { $ref: '#/components/responses/NotFound' },
          ...commonAuthResponses,
        },
      },
      patch: {
        tags: ['Super Admin'],
        summary: 'Update tenant (name, planId, isActive)',
        description: 'Roles: SUPER_ADMIN.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/UpdateTenantRequest' } },
          },
        },
        responses: {
          '200': { description: 'Tenant updated' },
          '400': { $ref: '#/components/responses/ValidationError' },
          '404': { $ref: '#/components/responses/NotFound' },
          ...commonAuthResponses,
        },
      },
    },

    // =========================================================================
    // USERS
    // =========================================================================
    '/api/users': {
      get: {
        tags: ['Users'],
        summary: 'List users in current tenant',
        description: 'Roles: TENANT_ADMIN, SUPER_ADMIN (via X-Tenant-ID).',
        parameters: [
          tenantHeaderRef,
          pageParamRef,
          limitParamRef,
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'role', in: 'query', schema: { type: 'string', enum: ['TENANT_ADMIN', 'TENANT_USER'] } },
          { name: 'isActive', in: 'query', schema: { type: 'boolean' } },
        ],
        responses: {
          '200': { description: 'Paginated list of tenant users' },
          ...commonAuthResponses,
        },
      },
      post: {
        tags: ['Users'],
        summary: 'Create a user in current tenant',
        description: 'Roles: TENANT_ADMIN, SUPER_ADMIN (via X-Tenant-ID).',
        parameters: [tenantHeaderRef],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/CreateUserRequest' } },
          },
        },
        responses: {
          '201': { description: 'User created' },
          '400': { $ref: '#/components/responses/ValidationError' },
          '409': { $ref: '#/components/responses/Conflict' },
          ...commonAuthResponses,
        },
      },
    },
    '/api/users/{id}': {
      patch: {
        tags: ['Users'],
        summary: 'Update a user in current tenant',
        description: 'Roles: TENANT_ADMIN, SUPER_ADMIN (via X-Tenant-ID).',
        parameters: [
          tenantHeaderRef,
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/UpdateUserRequest' } },
          },
        },
        responses: {
          '200': { description: 'User updated' },
          '400': { $ref: '#/components/responses/ValidationError' },
          '404': { $ref: '#/components/responses/NotFound' },
          '409': { $ref: '#/components/responses/Conflict' },
          ...commonAuthResponses,
        },
      },
      delete: {
        tags: ['Users'],
        summary: 'Delete a user in current tenant',
        description: 'Roles: TENANT_ADMIN, SUPER_ADMIN (via X-Tenant-ID).',
        parameters: [
          tenantHeaderRef,
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'User deleted' },
          '404': { $ref: '#/components/responses/NotFound' },
          '409': { $ref: '#/components/responses/Conflict' },
          ...commonAuthResponses,
        },
      },
    },

    // =========================================================================
    // PROJECTS
    // =========================================================================
    '/api/projects': {
      get: {
        tags: ['Projects'],
        summary: 'List projects in current tenant',
        description: 'Roles: all (SUPER_ADMIN via X-Tenant-ID). Feature: projects.',
        parameters: [
          tenantHeaderRef,
          pageParamRef,
          limitParamRef,
          { name: 'search', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'Paginated list of projects' },
          ...commonAuthResponses,
        },
      },
      post: {
        tags: ['Projects'],
        summary: 'Create a project',
        description: 'Roles: TENANT_ADMIN, TENANT_USER. Feature: projects.',
        parameters: [tenantHeaderRef],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/CreateProjectRequest' } },
          },
        },
        responses: {
          '201': { description: 'Project created' },
          '400': { $ref: '#/components/responses/ValidationError' },
          ...commonAuthResponses,
        },
      },
    },
    '/api/projects/stats': {
      get: {
        tags: ['Projects'],
        summary: 'Get project and task analytics',
        description: 'Roles: all (SUPER_ADMIN via X-Tenant-ID). Feature: analytics.',
        parameters: [tenantHeaderRef],
        responses: {
          '200': { description: 'Project and task counts by status' },
          ...commonAuthResponses,
        },
      },
    },
    '/api/projects/export': {
      get: {
        tags: ['Projects'],
        summary: 'Export tenant projects as CSV',
        description: 'Roles: all (SUPER_ADMIN via X-Tenant-ID). Feature: export.',
        parameters: [tenantHeaderRef],
        responses: {
          '200': {
            description: 'CSV file download',
            content: {
              'text/csv': {
                schema: { type: 'string' },
              },
            },
          },
          ...commonAuthResponses,
        },
      },
    },
    '/api/projects/{id}': {
      get: {
        tags: ['Projects'],
        summary: 'Get project by ID',
        description: 'Roles: all (SUPER_ADMIN via X-Tenant-ID). Feature: projects.',
        parameters: [
          tenantHeaderRef,
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'Project details' },
          '404': { $ref: '#/components/responses/NotFound' },
          ...commonAuthResponses,
        },
      },
      patch: {
        tags: ['Projects'],
        summary: 'Update a project',
        description: 'Roles: TENANT_ADMIN, TENANT_USER. Feature: projects.',
        parameters: [
          tenantHeaderRef,
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/UpdateProjectRequest' } },
          },
        },
        responses: {
          '200': { description: 'Project updated' },
          '400': { $ref: '#/components/responses/ValidationError' },
          '404': { $ref: '#/components/responses/NotFound' },
          ...commonAuthResponses,
        },
      },
      delete: {
        tags: ['Projects'],
        summary: 'Delete a project',
        description: 'Roles: TENANT_ADMIN only. Feature: projects.',
        parameters: [
          tenantHeaderRef,
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'Project deleted' },
          '404': { $ref: '#/components/responses/NotFound' },
          ...commonAuthResponses,
        },
      },
    },

    // =========================================================================
    // TASKS
    // =========================================================================
    '/api/tasks': {
      get: {
        tags: ['Tasks'],
        summary: 'List tasks in current tenant',
        description: 'Roles: all (SUPER_ADMIN via X-Tenant-ID). Feature: tasks.',
        parameters: [
          tenantHeaderRef,
          pageParamRef,
          limitParamRef,
          { name: 'projectId', in: 'query', schema: { type: 'string' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['TODO', 'IN_PROGRESS', 'DONE'] } },
          { name: 'assigneeId', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'Paginated list of tasks' },
          ...commonAuthResponses,
        },
      },
      post: {
        tags: ['Tasks'],
        summary: 'Create a task',
        description: 'Roles: TENANT_ADMIN, TENANT_USER. Feature: tasks.',
        parameters: [tenantHeaderRef],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/CreateTaskRequest' } },
          },
        },
        responses: {
          '201': { description: 'Task created' },
          '400': { $ref: '#/components/responses/ValidationError' },
          '404': { $ref: '#/components/responses/NotFound' },
          ...commonAuthResponses,
        },
      },
    },
    '/api/tasks/{id}': {
      get: {
        tags: ['Tasks'],
        summary: 'Get task by ID',
        description: 'Roles: all (SUPER_ADMIN via X-Tenant-ID). Feature: tasks.',
        parameters: [
          tenantHeaderRef,
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'Task details' },
          '404': { $ref: '#/components/responses/NotFound' },
          ...commonAuthResponses,
        },
      },
      patch: {
        tags: ['Tasks'],
        summary: 'Update a task',
        description: 'Roles: TENANT_ADMIN, TENANT_USER. Feature: tasks.',
        parameters: [
          tenantHeaderRef,
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': { schema: { $ref: '#/components/schemas/UpdateTaskRequest' } },
          },
        },
        responses: {
          '200': { description: 'Task updated' },
          '400': { $ref: '#/components/responses/ValidationError' },
          '404': { $ref: '#/components/responses/NotFound' },
          ...commonAuthResponses,
        },
      },
      delete: {
        tags: ['Tasks'],
        summary: 'Delete a task',
        description: 'Roles: TENANT_ADMIN, TENANT_USER. Feature: tasks.',
        parameters: [
          tenantHeaderRef,
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: {
          '200': { description: 'Task deleted' },
          '404': { $ref: '#/components/responses/NotFound' },
          ...commonAuthResponses,
        },
      },
    },
  },
};
