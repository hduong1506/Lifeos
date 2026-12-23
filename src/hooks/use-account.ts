"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as account from "@/services/account";
import type { Profile, UserSettings } from "@/types/models";

export const ACCOUNT_KEYS = {
  profile: ["profile"] as const,
  settings: ["settings"] as const,
  notifications: ["notifications"] as const,
  activity: ["activity"] as const,
  sessions: ["sessions"] as const,
  authEvents: ["auth-events"] as const,
};

export function useProfile(initialData?: Profile | null) {
  return useQuery({
    queryKey: ACCOUNT_KEYS.profile,
    queryFn: account.getProfile,
    initialData: initialData ?? undefined,
  });
}

export function useSettings(initialData?: UserSettings | null) {
  return useQuery({
    queryKey: ACCOUNT_KEYS.settings,
    queryFn: account.getSettings,
    initialData: initialData ?? undefined,
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: account.updateSettings,
    onSuccess: (next) => qc.setQueryData(ACCOUNT_KEYS.settings, next),
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: account.updateProfile,
    onSuccess: (next) => qc.setQueryData(ACCOUNT_KEYS.profile, next),
  });
}

export function useNotifications() {
  return useQuery({
    queryKey: ACCOUNT_KEYS.notifications,
    queryFn: () => account.listNotifications(50),
    staleTime: 20_000,
  });
}
