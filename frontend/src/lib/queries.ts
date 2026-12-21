import { useQueries, useQuery } from '@tanstack/react-query';
import { api } from './api';
import type { Campaign, CandidateProfile, CandidateScore, Submission, SubmissionStats, TeamMember, Tenant } from './types';

/** Shared data hooks. One query key per resource, so pages reuse each other's cache. */

export function useCampaigns() {
  return useQuery<Campaign[]>({
    queryKey: ['campaigns'],
    queryFn: () => api.get('/campaigns').then((res) => res.data),
  });
}

export function useCampaign(id: string | undefined) {
  return useQuery<Campaign>({
    queryKey: ['campaign', id],
    queryFn: () => api.get(`/campaigns/${id}`).then((res) => res.data),
    enabled: !!id,
  });
}

export function useSubmissions(campaignId?: string) {
  return useQuery<Submission[]>({
    queryKey: campaignId ? ['submissions', { campaignId }] : ['submissions'],
    queryFn: () => api.get('/submissions', { params: campaignId ? { campaignId } : undefined }).then((res) => res.data),
  });
}

export function useSubmissionStats() {
  return useQuery<SubmissionStats>({
    queryKey: ['submission-stats'],
    queryFn: () => api.get('/submissions/stats').then((res) => res.data),
  });
}

/**
 * The score of each candidate in a list, in the same order. Uses the same cache entries as the
 * candidate page, so opening a candidate afterwards costs no extra request.
 */
export function useScores(submissions: Pick<Submission, 'id' | 'currentScoreId'>[]) {
  return useQueries({
    queries: submissions.map((submission) => ({
      queryKey: ['submission', submission.id, 'score'],
      queryFn: () => api.get<CandidateScore>(`/submissions/${submission.id}/score`).then((res) => res.data),
      enabled: !!submission.currentScoreId,
    })),
  });
}

/** The anonymised profile of each candidate in a list, in the same order. */
export function useProfiles(submissions: Pick<Submission, 'id' | 'currentProfileId'>[]) {
  return useQueries({
    queries: submissions.map((submission) => ({
      queryKey: ['submission', submission.id, 'profile'],
      queryFn: () => api.get<CandidateProfile>(`/submissions/${submission.id}/profile`).then((res) => res.data),
      enabled: !!submission.currentProfileId,
    })),
  });
}

/** The people in the workspace. Shared by the team page, the setup checklist and anything that names a colleague. */
export function useTeam(enabled = true) {
  return useQuery<TeamMember[]>({
    queryKey: ['team'],
    queryFn: () => api.get('/iam/team').then((res) => res.data),
    enabled,
  });
}

/** The signed-in user's own company. */
export function useTenant() {
  return useQuery<Tenant>({
    queryKey: ['tenant'],
    queryFn: () => api.get('/tenants/me').then((res) => res.data),
  });
}
