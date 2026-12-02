import { supabase } from './supabase';

// fetch que anexa o access_token do Supabase (Authorization: Bearer).
// Nao define Content-Type quando body e FormData.
export async function apiFetch(url, options = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
  return fetch(url, { ...options, headers });
}
