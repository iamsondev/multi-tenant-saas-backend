import express, { Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { swaggerSpec } from './docs/swagger';
import { notFound } from './middleware/notFound';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './modules/auth/auth.routes';
import adminRoutes from './modules/admin/admin.routes';
import usersRoutes from './modules/users/users.routes';
import projectsRoutes from './modules/projects/projects.routes';
import tasksRoutes from './modules/tasks/tasks.routes';

const app = express();

// Needed for accurate client IP behind Render's reverse proxy (used by rate limiting).
app.set('trust proxy', 1);

// Mount Swagger docs BEFORE the global helmet() middleware because helmet's default
// Content-Security-Policy breaks Swagger UI inline scripts/styles on localhost.
const docsHelmet = helmet({ contentSecurityPolicy: false });
app.get('/api/docs.json', docsHelmet, (_req: Request, res: Response) => {
  res.json(swaggerSpec);
});
app.use(
  '/api/docs',
  docsHelmet,
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    customSiteTitle: 'Multi-Tenant SaaS Core API Docs',
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'list',
    },
  })
);

app.use(helmet());

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. Postman, curl, server-to-server)
      if (!origin) {
        callback(null, true);
        return;
      }
      if (env.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Not allowed by CORS'));
    },
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Tenant-ID'],
  })
);

app.use(express.json({ limit: '1mb' }));

if (env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      uptime: process.uptime(),
    },
  });
});

// Mount API routers
app.use('/api', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/tasks', tasksRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
