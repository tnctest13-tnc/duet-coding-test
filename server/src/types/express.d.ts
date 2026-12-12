import type { PublicUser } from '../users/types.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by the session middleware when a valid session cookie is present. */
      user?: PublicUser;
    }
  }
}

export {};
