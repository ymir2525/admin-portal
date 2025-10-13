import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Guard against recreating on Vite HMR
const globalKey = '__supabase_singleton__';

const client =
  globalThis[globalKey] ||
  createClient(url, key, {
    auth: {
      // We're NOT using Supabase Auth for login in this option.
      persistSession: false,
      autoRefreshToken: false,
      storageKey: 'custom-admin-none',
    },
  });

if (!globalThis[globalKey]) {
  globalThis[globalKey] = client;
}

export const supabase = client;
