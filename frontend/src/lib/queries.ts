import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import type { Campaign, Submission, SubmissionStats } from './types';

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
