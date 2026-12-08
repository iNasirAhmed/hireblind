/**
 * Role helpers mirroring the backend role hierarchy:
 * OWNER > ADMIN > RECRUITER > INTERVIEWER.
 */
export type Role = 'OWNER' | 'ADMIN' | 'RECRUITER' | 'INTERVIEWER';

/** OWNER and ADMIN can manage the team, reveal identities and view the audit log. */
export function hasAdminPrivileges(role?: string | null): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}
