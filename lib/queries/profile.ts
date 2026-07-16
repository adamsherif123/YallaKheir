import { supabase } from '@/lib/supabase';

// The one write this session adds beyond auth itself (per the brief's own
// "if you add it" allowance) — lets a new user (whose profiles row was
// auto-created by the Session-7 trigger with display_name still null) set
// a name from the Profile screen.
export async function updateDisplayName(userId: string, displayName: string): Promise<void> {
  const { error } = await supabase.from('profiles').update({ display_name: displayName }).eq('id', userId);
  if (error) throw new Error(error.message);
}
