/**
 * Role helpers mirroring the backend role hierarchy:
 * OWNER > ADMIN > RECRUITER > INTERVIEWER.
 */
export type Role = 'OWNER' | 'ADMIN' | 'RECRUITER' | 'INTERVIEWER';

/** OWNER and ADMIN manage jobs and the team, reveal identities and read the audit log. */
export function hasAdminPrivileges(role?: string | null): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}

/** RECRUITER and above shortlist, reject and write notes. INTERVIEWER is read-only. */
export function canDecide(role?: string | null): boolean {
  return hasAdminPrivileges(role) || role === 'RECRUITER';
}
