import { Capacitor } from '@capacitor/core';
import { supabase } from '@/integrations/supabase/client';
import { PUBLIC_BASE_URL } from '@/lib/appLinks';

export interface GoogleSignInResult {
  error: string | null;
  /** Null means the browser is continuing through Google's redirect. */
  needsUsername: boolean | null;
  cancelled: boolean;
}

function result(error: string | null, needsUsername: boolean | null = null, cancelled = false): GoogleSignInResult {
  return { error, needsUsername, cancelled };
}

async function getNativeGoogleClientId() {
  const { data, error } = await supabase.functions.invoke('google-auth-config');
  if (error) throw new Error('Google sign-in is not configured yet. Please use email login.');
  const webClientId = (data as { webClientId?: unknown } | null)?.webClientId;
  if (typeof webClientId !== 'string' || !webClientId.trim()) {
    throw new Error('Google sign-in is not configured yet. Please use email login.');
  }
  return webClientId.trim();
}

export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  if (!Capacitor.isNativePlatform()) {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: PUBLIC_BASE_URL },
      });
      return result(error?.message ?? null);
    } catch (error) {
      return result(error instanceof Error ? error.message : 'Google sign-in could not be started.');
    }
  }

  try {
    const webClientId = await getNativeGoogleClientId();
    const { SocialLogin } = await import('@capgo/capacitor-social-login');

    await SocialLogin.initialize({
      google: {
        webClientId,
        mode: 'online',
        // Supabase needs only the native ID token; do not request extra API authorization.
        skipAuthOnlyAuthorizationAfterSignIn: true,
      },
    });

    const response = await SocialLogin.login({
      provider: 'google',
      options: {
        style: 'bottom',
        autoSelectEnabled: false,
        filterByAuthorizedAccounts: false,
      },
    });
    const idToken = 'idToken' in response.result ? response.result.idToken : null;
    if (!idToken) return result('Google did not return a sign-in token. Please try again.');

    const { error: authError } = await supabase.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
    });
    if (authError) return result(authError.message);

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return result(userError?.message || 'Could not load your account. Please try again.');

    const [{ data: profile, error: profileError }, { data: roleData, error: roleError }] = await Promise.all([
      supabase.from('profiles').select('username').eq('id', user.id).maybeSingle(),
      supabase.from('user_roles').select('role').eq('user_id', user.id).maybeSingle(),
    ]);
    if (profileError) return result(profileError.message);
    if (roleError) return result(roleError.message);

    return result(null, roleData?.role === 'customer' ? !profile?.username : false);
  } catch (error) {
    if ((error as { code?: string })?.code === 'USER_CANCELLED') return result(null, null, true);
    return result(error instanceof Error ? error.message : 'Google sign-in could not be completed. Please try again.');
  }
}
