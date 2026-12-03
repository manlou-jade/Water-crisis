import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { CommitteeMember } from '../types/committee';

export interface UseMemberResult {
  member: CommitteeMember | null;
  loading: boolean;
  error: string | null;
  isMember: boolean;
  isAdmin: boolean;
  refreshMember: () => void;
}

export function useMember(user: User | null): UseMemberResult {
  const [member, setMember] = useState<CommitteeMember | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(user));
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const refreshMember = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    let active = true;

    if (!user) {
      setMember(null);
      setLoading(false);
      setError(null);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setError(null);

    supabase
      .from('members')
      .select('user_id, email, full_name, role, job_title, active, created_at')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) {
          setMember(null);
          setError(queryError.message || 'Could not load committee membership.');
        } else {
          setMember((data as CommitteeMember | null) ?? null);
          setError(null);
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id, refreshTick]);

  const isMember = Boolean(user && member && member.active);
  const isAdmin = Boolean(isMember && member?.role === 'admin');

  return {
    member,
    loading,
    error,
    isMember,
    isAdmin,
    refreshMember,
  };
}
