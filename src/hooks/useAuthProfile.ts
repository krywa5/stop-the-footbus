import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getCurrentProfile, subscribeToAuthChanges } from '@/services/authService';

export const AUTH_PROFILE_QUERY_KEY = ['auth', 'currentProfile'] as const;

export function useAuthProfile() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges(() => {
      void queryClient.invalidateQueries({ queryKey: AUTH_PROFILE_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    });
    return unsubscribe;
  }, [queryClient]);

  return useQuery({
    queryKey: AUTH_PROFILE_QUERY_KEY,
    queryFn: getCurrentProfile,
    staleTime: 30_000,
  });
}
