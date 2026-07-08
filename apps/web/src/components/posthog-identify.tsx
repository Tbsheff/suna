'use client';

import { useAuth } from '@/features/providers/auth-provider';
import posthog from 'posthog-js';
import { useEffect } from 'react';

export const PostHogIdentify = () => {
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;

    if (user?.id) {
      posthog.identify(user.id, { email: user.email });
    } else {
      posthog.reset();
    }
  }, [isLoading, user?.email, user?.id]);

  return null;
};
