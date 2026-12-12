export const ROLES = ['student', 'instructor'] as const;
export type Role = (typeof ROLES)[number];

/** A user as exposed by the API. Never includes the password hash. */
export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  createdAt: string;
}
