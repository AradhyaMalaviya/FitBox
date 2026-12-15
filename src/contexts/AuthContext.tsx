import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Session } from '@supabase/supabase-js';
import { signUpSchema, signInSchema } from '@/lib/authSchemas';
import { useLocation } from 'react-router-dom';

interface User {
  id: string; // Same as profileId for backwards compatibility
  profileId: string;
  authUserId: string;
  username: string;
  phoneNumber: string;
  isGuest: boolean;
  guestSessionId?: string;
}

interface AuthContextType {
  recovering: boolean;
  user: User | null;
  session: Session | null;
  authUserId: string | null;
  profileId: string | null;
  signUp: (email: string, fullName: string, username: string, password: string) => Promise<{ success: boolean; confirmationRequired?: boolean; error?: string }>;
  signIn: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  continueAsGuest: (guestName: string) => void;
  signOut: () => Promise<void>;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// The SDK clears the URL fragment before the lazy reset page may mount.
let recoveryToken = (() => {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  return window.location.pathname === '/reset-password' && hash.get('type') === 'recovery'
    ? hash.get('access_token') : null;
})();

const fetchUserProfile = async (
  authUserId: string,
  userEmail?: string,
  metadata?: Record<string, unknown>
): Promise<User> => {
  // First attempt to query the profile row created by DB trigger
  const first = await supabase
    .from('profiles')
    .select('*')
    .eq('auth_user_id', authUserId)
    .maybeSingle();

  // Retry once, but never insert after a failed read.
  let profile = first.data;
  if (first.error || !profile) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const retry = await supabase
      .from('profiles')
      .select('*')
      .eq('auth_user_id', authUserId)
      .maybeSingle();
    if (retry.error) throw retry.error;
    profile = retry.data;
  }

  // If still missing, attempt to self-heal by inserting missing profile record
  if (!profile) {
    const rawUsername = (
      (metadata?.username as string) ||
      userEmail?.split('@')[0] ||
      `user_${authUserId.slice(0, 6)}`
    )
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    const cleanUsername = rawUsername || `user_${authUserId.slice(0, 8)}`;

    const { data: newProfile, error: insertError } = await supabase
      .from('profiles')
      .insert({
        id: crypto.randomUUID(),
        auth_user_id: authUserId,
        username: cleanUsername,
        phone_number: (metadata?.phone_number as string) || null,
      })
      .select('*')
      .maybeSingle();

    if (insertError) throw insertError;
    profile = newProfile;
  }

  if (profile) {
    return {
      id: profile.id,
      profileId: profile.id,
      authUserId,
      username: profile.username || 'User',
      phoneNumber: profile.phone_number || '',
      isGuest: false,
    };
  }

  throw new Error('Missing profile');
};

function guestIdentity(name: string, guestSessionId: string = crypto.randomUUID()): User {
  return {
    id: 'guest', authUserId: 'guest', profileId: 'guest',
    username: name.trim() || 'Athlete', phoneNumber: '', isGuest: true, guestSessionId,
  };
}

function readGuest(): User | null {
  try {
    const stored = JSON.parse(localStorage.getItem('fitBoxUser') || 'null');
    if (stored?.isGuest === true && typeof stored.username === 'string') {
      return guestIdentity(stored.username, typeof stored.guestSessionId === 'string' ? stored.guestSessionId : 'legacy');
    }
  } catch {
    // Ignore invalid guest data.
  }
  return null;
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const [profileError, setProfileError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [recoveryId, setRecoveryId] = useState<string | null>(null);

  useEffect(() => {
    let currentId: string | undefined;
    let generation = 0;
    // INITIAL_SESSION also runs on first load. Avoid competing getSession reads.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'PASSWORD_RECOVERY' || (recoveryToken && next?.access_token === recoveryToken)) {
        setRecoveryId(next?.user.id ?? null);
      } else if (!next || event === 'USER_UPDATED' || (currentId && currentId !== next.user.id)) {
        setRecoveryId(null);
      }
      recoveryToken = null;
      if (!next) {
        generation++;
        currentId = undefined;
        setProfileError('');
        setUser(event === 'INITIAL_SESSION' ? readGuest() : null);
        setLoading(false);
        return;
      }

      const { id, email, user_metadata } = next.user;
      if (currentId === id) return;
      currentId = id;
      const request = ++generation;
      localStorage.removeItem('fitBoxUser');
      setUser(null);
      setProfileError('');
      setLoading(true);
      // Run database work outside the Supabase auth callback.
      setTimeout(async () => {
        if (request !== generation) return;
        try {
          const profile = await fetchUserProfile(id, email, user_metadata);
          if (request === generation) setUser(profile);
        } catch {
          if (request === generation) setProfileError('Could not load your FitBox profile. Please retry.');
        } finally {
          if (request === generation) setLoading(false);
        }
      }, 0);
    });
    const syncGuest = (event: StorageEvent) => {
      if (!currentId && event.key === 'fitBoxUser') setUser(readGuest());
    };
    window.addEventListener('storage', syncGuest);
    return () => {
      generation++;
      window.removeEventListener('storage', syncGuest);
      subscription.unsubscribe();
    };
  }, [attempt]);

  const signUp = async (email: string, fullName: string, username: string, password: string) => {
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const normalizedUsername = username.trim().toLowerCase();
      const trimmedFullName = fullName.trim();

      // Validate inputs
      const validation = signUpSchema.safeParse({
        email: normalizedEmail,
        fullName: trimmedFullName,
        username: normalizedUsername,
        password,
      });
      if (!validation.success) {
        return { success: false, error: validation.error.issues[0]?.message || 'Invalid registration details' };
      }

      // Sign up with Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          emailRedirectTo: window.location.origin + '/auth',
          data: {
            username: normalizedUsername,
            full_name: trimmedFullName,
          },
        },
      });

      if (authError) {
        const msg = authError.message || '';
        if (msg.includes('already registered') || msg.includes('already been registered')) {
          return { success: false, error: 'An account with that email already exists. Please sign in or use a different email.' };
        }
        if (
          msg.includes('profiles_username_key') ||
          msg.includes('profiles_username_unique') ||
          (msg.toLowerCase().includes('duplicate key') && msg.toLowerCase().includes('username'))
        ) {
          return { success: false, error: 'That username is already taken. Please choose a different username.' };
        }
        if (msg.includes('Database error saving new user')) {
          return { success: false, error: 'Could not save your account. Try another username. If the problem continues, contact support.' };
        }
        if (msg === 'Failed to fetch') {
          return { success: false, error: 'Could not connect to FitBox. Check your connection and try again.' };
        }
        return { success: false, error: msg };
      }

      if (!authData.user) {
        return { success: false, error: 'Failed to create account. Please try again.' };
      }

      // Check for fake signup (user already exists but Supabase returns user with empty identities when email confirmation is on)
      if (authData.user.identities && authData.user.identities.length === 0) {
        return { success: false, error: 'An account with that email already exists. Please sign in or use a different email.' };
      }

      return { success: true, confirmationRequired: !authData.session };
    } catch (error) {
      console.error('Signup error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to sign up';
      if (errorMessage === 'Failed to fetch') {
        return { success: false, error: 'Could not connect to FitBox. Check your connection and try again.' };
      }
      return { success: false, error: errorMessage };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const normalizedEmail = email.trim().toLowerCase();

      // Validate inputs
      const validation = signInSchema.safeParse({ email: normalizedEmail, password });
      if (!validation.success) {
        return { success: false, error: validation.error.issues[0]?.message || 'Invalid email or password' };
      }

      // Sign in with Supabase Auth
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error) {
        const msg = error.message || '';
        if (msg.includes('Invalid login credentials')) {
          return { success: false, error: 'Invalid email or password. Please check your credentials and try again.' };
        }
        if (msg.includes('Email not confirmed')) {
          return { success: false, error: 'Your email address has not been confirmed yet. Please check your inbox for the confirmation link.' };
        }
        if (msg === 'Failed to fetch') {
          return { success: false, error: 'Could not connect to FitBox. Check your connection and try again.' };
        }
        return { success: false, error: msg };
      }

      if (!data.session) {
        return { success: false, error: 'Failed to sign in. Please try again.' };
      }

      return { success: true };
    } catch (error) {
      console.error('Signin error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to sign in';
      if (errorMessage === 'Failed to fetch') {
        return { success: false, error: 'Could not connect to FitBox. Check your connection and try again.' };
      }
      return { success: false, error: errorMessage };
    }
  };

  const resetPassword = async (email: string) => {
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || !normalizedEmail.includes('@')) {
        return { success: false, error: 'Please enter a valid email address.' };
      }

      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) {
        if (error.message === 'Failed to fetch') {
          return {
            success: false,
            error:
              'Could not connect to FitBox. Check your connection and try again.',
          };
        }
        return { success: false, error: error.message };
      }
      return { success: true };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to send reset email';
      return { success: false, error: errorMessage };
    }
  };

  const continueAsGuest = (guestName: string) => {
    const guestUser = guestIdentity(guestName);
    setUser(guestUser);
    localStorage.setItem('fitBoxUser', JSON.stringify(guestUser));
  };

  const signOut = async () => {
    if (session) {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    }
    setProfileError('');
    setUser(null);
    setSession(null);
    localStorage.removeItem('fitBoxUser');
  };

  if (profileError && pathname !== '/reset-password') {
    return (
      <main className="min-h-screen grid place-content-center gap-4 p-6 text-center">
        <p role="alert">{profileError}</p>
        <button className="text-primary" onClick={() => {
          setLoading(true);
          setProfileError('');
          setAttempt(value => value + 1);
        }}>Retry</button>
        <button onClick={() => signOut().catch(() => setProfileError('Sign out failed. Please try again.'))}>Sign Out</button>
      </main>
    );
  }

  const authUserId = user?.authUserId ?? null;
  const profileId = user?.profileId || null;

  return (
    <AuthContext.Provider value={{ recovering: !!recoveryId && recoveryId === session?.user.id, user, session: user ? session : null, authUserId, profileId, signUp, signIn, resetPassword, continueAsGuest, signOut, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components -- Intentional co-location of Provider and Hook
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
