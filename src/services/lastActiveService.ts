import { supabase } from '@/lib/supabase';

let lastTouchMs = 0;
const MIN_INTERVAL_MS = 120_000;

/** Throttled heartbeat for DAU / last active (requires `touch_profile_last_active` RPC). */
export async function maybeTouchLastActive(): Promise<void> {
  if (Date.now() - lastTouchMs < MIN_INTERVAL_MS) return;
  lastTouchMs = Date.now();
  const { error } = await supabase.rpc('touch_profile_last_active');
  if (error) {
    lastTouchMs = 0;
  }
}
