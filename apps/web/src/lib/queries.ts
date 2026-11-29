import { useQuery } from '@tanstack/react-query';
import type { Host, LiveSession, Workspace } from '@hostroll/shared';
import { api } from './api';

export type Me = { user: { id: string; email: string; name: string | null }; workspace: Workspace | null };

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/api/me') });

export const useHosts = () =>
  useQuery({
    queryKey: ['hosts'],
    queryFn: () => api<{ hosts: Host[] }>('/api/hosts').then((r) => r.hosts),
  });

export const useSessions = (from: string, to: string) =>
  useQuery({
    queryKey: ['sessions', from, to],
    queryFn: () =>
      api<{ sessions: LiveSession[] }>(`/api/sessions?from=${from}&to=${to}`).then((r) => r.sessions),
  });
