import type { RequestHandler } from 'express';
import { HttpError } from './lib/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Second CSRF layer, on top of SameSite=Strict cookies.
 *
 * Browsers attach an `Origin` header to every cross-origin request and to
 * same-origin non-GET fetches. If one is present on a state-changing request
 * it must be one of the configured app origins. Requests without an Origin
 * (curl, server-to-server, tests) carry no ambient browser cookies from a
 * third-party page, so they are allowed through to normal authentication.
 */
export function requireTrustedOrigin(allowedOrigins: readonly string[]): RequestHandler {
  const allowed = new Set(allowedOrigins.map((o) => new URL(o).origin));
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.get('origin');
    if (origin !== undefined && !allowed.has(origin)) {
      throw new HttpError(403, 'BAD_ORIGIN', 'Request origin is not allowed');
    }
    // Browsers that send Sec-Fetch-Site tell us directly when a request is cross-site.
    if (req.get('sec-fetch-site') === 'cross-site') {
      throw new HttpError(403, 'BAD_ORIGIN', 'Cross-site requests are not allowed');
    }
    next();
  };
}

/**
 * Bodies must be JSON. HTML forms cannot send application/json cross-origin
 * without a CORS preflight (which this API never grants), so this also closes
 * the classic form-post CSRF route.
 */
export const requireJsonBody: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  const hasBody = Number(req.get('content-length') ?? 0) > 0 || req.get('transfer-encoding');
  if (hasBody && !req.is('application/json')) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Request body must be application/json');
  }
  next();
};
