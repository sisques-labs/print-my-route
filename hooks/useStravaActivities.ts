'use client';

import useSWR from 'swr';
import { StravaSummaryActivity } from '@/types/strava';

const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Failed to fetch activities');
  }
  const data = await res.json();
  return data.activities;
};

export function useStravaActivities(page: number = 1, perPage: number = 30) {
  const { data, error, isLoading, mutate } = useSWR<StravaSummaryActivity[]>(
    `/api/strava/activities?page=${page}&per_page=${perPage}`,
    fetcher,
    {
      revalidateOnFocus: false,
      dedupingInterval: 60000, // Cache for 1 minute
    }
  );

  return {
    activities: data,
    isLoading,
    isError: error,
    mutate,
  };
}
