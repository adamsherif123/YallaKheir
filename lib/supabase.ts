// Required before @supabase/supabase-js on React Native — the client
// depends on WHATWG URL parsing that Hermes doesn't provide natively.
// Must be imported before `createClient` is ever called.
import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// Fail loudly rather than silently constructing a client pointed at
// `undefined` — that would otherwise surface as a confusing network error
// on the first query, far from this file, with no clue what's actually
// wrong. `.env` is gitignored; see `.env.example` for the two variable
// names this reads.
if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL and/or EXPO_PUBLIC_SUPABASE_ANON_KEY. ' +
      'Add both to your .env file (see .env.example) and restart the dev server.',
  );
}

// The one configured client for the whole app — import this everywhere,
// never call createClient() a second time.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    // There is no OAuth-redirect/magic-link web flow in this app (phone
    // OTP only) — no URL ever carries a session to parse.
    detectSessionInUrl: false,
  },
});
