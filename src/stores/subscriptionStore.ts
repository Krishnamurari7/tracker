import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

import { mmkvPersistStorage } from '@/lib/zustandStorage';
import { useAuthStore } from '@/stores/authStore';
import { supabase } from '@/lib/supabase';
import type { PlanTier, Subscription, TablesInsert } from '@/types/database.types';

export type SubscriptionAsyncResult = { success: true } | { success: false; error: string };

type SubscriptionLoading = {
  check: boolean;
  mutate: boolean;
};

function computeIsPremium(plan: PlanTier, sub: Subscription | null): boolean {
  if (plan === 'premium' || plan === 'pro') return true;
  if (sub?.status === 'active' && (sub.plan === 'premium' || sub.plan === 'pro')) return true;
  return false;
}

type SubscriptionState = {
  currentPlan: PlanTier;
  subscription: Subscription | null;
  isPremium: boolean;
  loading: SubscriptionLoading;
  error: string | null;
  checkSubscription: () => Promise<SubscriptionAsyncResult>;
  subscribe: (args: {
    plan: 'premium' | 'pro';
    amount: number;
    platform: NonNullable<TablesInsert<'subscriptions'>['platform']>;
    paymentId?: string | null;
    /** Defaults to monthly. Lifetime uses a far-future end date in the DB. */
    billing?: 'monthly' | 'quarterly' | 'yearly' | 'lifetime';
  }) => Promise<SubscriptionAsyncResult>;
  cancelSubscription: () => Promise<SubscriptionAsyncResult>;
  hydrateFromProfile: () => void;
};

export const useSubscriptionStore = create<SubscriptionState>()(
  persist(
    immer((set, get) => ({
      currentPlan: 'free',
      subscription: null,
      isPremium: false,
      loading: { check: false, mutate: false },
      error: null,

      hydrateFromProfile: () => {
        const profile = useAuthStore.getState().user;
        if (!profile?.plan) return;
        const plan = profile.plan as PlanTier;
        set((d) => {
          d.currentPlan = plan;
          d.isPremium = computeIsPremium(plan, d.subscription);
        });
      },

      checkSubscription: async () => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        set((d) => {
          d.loading.check = true;
          d.error = null;
        });
        try {
          const { data: profile } = await supabase.from('profiles').select('plan').eq('id', uid).maybeSingle();
          const plan = (profile?.plan as PlanTier | undefined) ?? get().currentPlan;

          const { data: subRow, error } = await supabase
            .from('subscriptions')
            .select('*')
            .eq('user_id', uid)
            .eq('status', 'active')
            .order('end_date', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (error) throw error;

          set((d) => {
            d.currentPlan = plan;
            d.subscription = subRow ?? null;
            d.isPremium = computeIsPremium(plan, subRow ?? null);
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not load subscription';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.loading.check = false;
          });
        }
      },

      subscribe: async ({ plan, amount, platform, paymentId, billing = 'monthly' }) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          const start = new Date();
          const end = new Date(start);
          if (billing === 'lifetime') {
            end.setFullYear(end.getFullYear() + 100);
          } else {
            const months =
              billing === 'monthly' ? 1 : billing === 'quarterly' ? 3 : billing === 'yearly' ? 12 : 1;
            end.setMonth(end.getMonth() + months);
          }

          const { data: inserted, error: insErr } = await supabase
            .from('subscriptions')
            .insert({
              user_id: uid,
              plan,
              amount,
              currency: 'INR',
              start_date: start.toISOString(),
              end_date: end.toISOString(),
              status: 'active',
              payment_id: paymentId ?? null,
              platform,
              auto_renew: billing !== 'lifetime',
            })
            .select()
            .single();
          if (insErr) throw insErr;

          const nextPlan: PlanTier = plan;
          const { error: profErr } = await supabase
            .from('profiles')
            .update({ plan: nextPlan, plan_expiry: end.toISOString() })
            .eq('id', uid);
          if (profErr) throw profErr;

          set((d) => {
            d.subscription = inserted;
            d.currentPlan = nextPlan;
            d.isPremium = computeIsPremium(nextPlan, inserted);
          });
          await useAuthStore.getState().refreshSession();
          await get().checkSubscription();
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not subscribe';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.loading.mutate = false;
          });
        }
      },

      cancelSubscription: async () => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        const sub = get().subscription;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        if (!sub) {
          return { success: false as const, error: 'No active subscription' };
        }
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          const { data: updated, error } = await supabase
            .from('subscriptions')
            .update({ status: 'cancelled', auto_renew: false })
            .eq('id', sub.id)
            .select()
            .single();
          if (error) throw error;

          const { error: pErr } = await supabase
            .from('profiles')
            .update({ plan: 'free', plan_expiry: null })
            .eq('id', uid);
          if (pErr) throw pErr;

          set((d) => {
            d.subscription = updated;
            d.currentPlan = 'free';
            d.isPremium = computeIsPremium('free', updated);
          });
          await useAuthStore.getState().refreshSession();
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not cancel subscription';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.loading.mutate = false;
          });
        }
      },
    })),
    {
      name: 'examready-subscription',
      storage: mmkvPersistStorage,
      partialize: (s) => ({
        currentPlan: s.currentPlan,
        subscription: s.subscription,
        isPremium: s.isPremium,
      }),
    },
  ),
);
