import path from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type ErrorRequestHandler, type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { loadSession, requireAuth } from './auth/middleware.js';
import { authRouter } from './auth/routes.js';
import type { Config } from './config.js';
import { coursesRouter, meRouter } from './courses/routes.js';
import type { Db } from './db/pool.js';
import { HttpError, type ErrorBody } from './lib/errors.js';
import { requireJsonBody, requireTrustedOrigin } from './security.js';

export interface AppDeps {
  db: Db;
  config: Config;
  logger: Logger;
}

export function createApp({ db, config, logger }: AppDeps): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);
  app.set('query parser', 'simple');

  app.use(
    helmet({
      // The SPA is served from the same origin and only loads its own bundles.
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          fontSrc: ["'self'"],
          // Only ask browsers to upgrade to HTTPS when we are actually served over HTTPS.
          upgradeInsecureRequests: config.cookieSecure ? [] : null,
        },
      },
      hsts: config.cookieSecure,
    }),
  );

  // Access log without bodies, cookies or query strings (no secrets in logs).
  app.use((req, res, next) => {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      logger.info(
        {
          method: req.method,
          path: req.path,
          status: res.statusCode,
          ms: Number(process.hrtime.bigint() - start) / 1e6,
        },
        'request',
      );
    });
    next();
  });

  const api = express.Router();
  api.use(requireTrustedOrigin(config.appOrigins));
  api.use(requireJsonBody);
  api.use(express.json({ limit: '100kb' }));
  api.use(cookieParser());
  api.use(loadSession(db));
  // API responses are per-user; never let a shared cache keep them.
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  api.get('/health', async (_req, res) => {
    await db.query('SELECT 1');
    res.json({ status: 'ok' });
  });
  api.use('/auth', authRouter(db, config));
  api.use('/courses', coursesRouter(db));
  api.use('/me', requireAuth, meRouter(db));
  api.use((_req, _res, next) => next(new HttpError(404, 'NOT_FOUND', 'Endpoint not found')));

  app.use('/api', api);

  if (config.webDistDir) {
    const dist = path.resolve(config.webDistDir);
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    // Client-side routing: any other GET returns the SPA shell.
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  app.use(errorHandler(logger));
  return app;
}

function errorHandler(logger: Logger): ErrorRequestHandler {
  return (err: unknown, _req, res, _next) => {
    let status = 500;
    let body: ErrorBody = {
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
    };

    if (err instanceof HttpError) {
      status = err.status;
      body = {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details === undefined ? {} : { details: err.details }),
        },
      };
    } else if (isBodyParserError(err)) {
      if (err.type === 'entity.too.large') {
        status = 413;
        body = { error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' } };
      } else {
        status = 400;
        body = { error: { code: 'VALIDATION_ERROR', message: 'Request body is not valid JSON' } };
      }
    } else {
      // Unexpected: log the detail, return nothing internal to the client.
      logger.error({ err }, 'unhandled error');
    }

    if (status === 401) res.set('WWW-Authenticate', 'Cookie realm="lms"');
    res.status(status).json(body);
  };
}

function isBodyParserError(err: unknown): err is { type: string; status: number } {
  return (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    typeof (err as { type: unknown }).type === 'string' &&
    String((err as { type: string }).type).startsWith('entity.')
  );
}
