import { useEffect, useState } from 'react';
import { supabase, errMsg, SUPABASE_URL, SUPABASE_KEY, type Role } from '../lib';
import { DEMO } from '../demo';

type Provider = 'apple' | 'google';
const PENDING_ROLE = 'comped-pending-role';
const LAST_METHOD = 'comped-last-method';

// Only show a button once that provider is switched on in Supabase, so a half set up provider never shows an error page.
let enabledCache: Provider[] | null = null;
async function enabledProviders(): Promise<Provider[]> {
  if (enabledCache) return enabledCache;
  if (DEMO) return (enabledCache = []); // the preview never talks to the real project
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } });
    const ext = (await res.json())?.external ?? {};
    enabledCache = (['apple', 'google'] as Provider[]).filter((p) => ext[p] === true);
  } catch {
    return [];
  }
  return enabledCache;
}

export const pendingRole = (): Role | null => {
  try { const r = localStorage.getItem(PENDING_ROLE); return r === 'business' || r === 'creator' ? r : null; } catch { return null; }
};
export const clearPendingRole = () => { try { localStorage.removeItem(PENDING_ROLE); } catch { /* storage unavailable */ } };
const lastMethod = () => { try { return localStorage.getItem(LAST_METHOD); } catch { return null; } };

const AppleLogo = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M16.37 12.6c-.02-2.3 1.88-3.4 1.96-3.46-1.07-1.56-2.73-1.78-3.32-1.8-1.41-.14-2.76.83-3.47.83-.72 0-1.82-.81-3-.79-1.54.02-2.96.9-3.76 2.28-1.6 2.78-.41 6.9 1.15 9.15.76 1.1 1.67 2.34 2.86 2.3 1.15-.05 1.58-.74 2.97-.74 1.38 0 1.77.74 2.98.72 1.23-.02 2.01-1.12 2.76-2.23.87-1.28 1.23-2.51 1.25-2.58-.03-.01-2.4-.92-2.42-3.68zM14.1 5.86c.63-.77 1.06-1.83.94-2.89-.91.04-2.01.61-2.66 1.37-.58.67-1.1 1.76-.96 2.8 1.02.08 2.05-.51 2.68-1.28z" /></svg>
);
const GoogleLogo = () => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>
);

// role is the creator/business choice on the sign-up tab, null on sign in.
export function OAuthButtons({ role, onError }: { role: Role | null; onError: (msg: string | null) => void }) {
  const [busy, setBusy] = useState<Provider | null>(null);
  const [enabled, setEnabled] = useState<Provider[]>(enabledCache ?? []);
  const last = lastMethod();

  useEffect(() => {
    let live = true;
    enabledProviders().then((p) => { if (live) setEnabled(p); });
    return () => { live = false; };
  }, []);

  async function go(provider: Provider) {
    onError(null);
    setBusy(provider);
    try {
      // A brand new account picks up this choice on the finish-signing-up screen.
      if (role) localStorage.setItem(PENDING_ROLE, role); else clearPendingRole();
      localStorage.setItem(LAST_METHOD, provider);
    } catch { /* storage unavailable */ }
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin + import.meta.env.BASE_URL },
    });
    if (error) {
      setBusy(null);
      onError(errMsg(error));
    }
  }

  if (enabled.length === 0) return null;

  return (
    <div className="oauth">
      {enabled.includes('apple') && <button type="button" className="btn oauth-apple" disabled={busy !== null} onClick={() => go('apple')}>
        <AppleLogo />{busy === 'apple' ? 'One sec…' : 'Continue with Apple'}
        {!role && last === 'apple' && <span className="oauth-last">Last used</span>}
      </button>}
      {enabled.includes('google') && <button type="button" className="btn secondary" disabled={busy !== null} onClick={() => go('google')}>
        <GoogleLogo />{busy === 'google' ? 'One sec…' : 'Continue with Google'}
        {!role && last === 'google' && <span className="oauth-last">Last used</span>}
      </button>}
      <div className="or-line"><span>or use email</span></div>
    </div>
  );
}
