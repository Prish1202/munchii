import { ROLE_LANDING, type UserRole } from '../types/auth';

/** Keep post-auth routing consistent for email, Google and returning sessions. */
export function getAuthLandingPath(role: UserRole, username?: string | null) {
  return role === 'customer' && !username ? '/customer/setup-username' : ROLE_LANDING[role];
}
