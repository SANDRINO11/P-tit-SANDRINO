import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import {
  supabase,
  isSupabaseConfigured,
  checkSupabaseHealth,
  markSupabaseOffline,
  isNetworkFetchError,
} from '../lib/supabase';
import {
  clearPendingReferralCode,
  getClientDeviceFingerprint,
  getPendingReferralCode,
  normalizeReferralCodeInput,
} from '../lib/referralLoyaltyService';

export type UserRole = 'member' | 'admin';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: 'active' | 'suspended';
  created_at: string;
}

interface LocalAccountRecord {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: 'active' | 'suspended';
  salt: string;
  passwordHash: string;
  created_at: string;
}

interface AuthResult {
  user: User;
  profile: Profile;
}

interface RegisterParams {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  referralCode?: string;
}

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  loginWithCredentials: (email: string, password: string) => Promise<AuthResult>;
  registerMember: (params: RegisterParams) => Promise<{ needsEmailConfirmation: boolean }>;
  updateLocalProfile: (updates: { full_name: string; phone: string }) => void;
  isConfigured: boolean;
  hasCloudSession: boolean;
  hasUnreachableCloudConfig: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LOCAL_SESSION_KEY = 'sandrino_auth_session';
const LOCAL_ACCOUNTS_KEY = 'sandrino_local_accounts';
const LAST_ACTIVITY_KEY = 'sandrino_last_activity_at';
export const SESSION_EXPIRED_NOTICE_KEY = 'sandrino_session_expired_notice';
export const SESSION_IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000; // 2 heures
const OWNER_EMAIL = 'petitsandrino1@gmail.com';

function readLastActivityAt(): number | null {
  try {
    const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeLastActivityAt(ts = Date.now()): void {
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(ts));
  } catch {
    // ignore storage errors
  }
}

function hasSessionIdleExpired(now = Date.now()): boolean {
  const lastAt = readLastActivityAt();
  if (!lastAt) return false;
  return now - lastAt >= SESSION_IDLE_TIMEOUT_MS;
}

function hasStoredSupabaseToken(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
        return true;
      }
    }
  } catch {
    // ignore storage access errors
  }
  return false;
}

function hasAnyStoredAuthSession(): boolean {
  try {
    if (localStorage.getItem(LOCAL_SESSION_KEY)) return true;
    if (hasStoredSupabaseToken()) return true;
  } catch {
    // ignore storage access errors
  }
  return false;
}

function clearAllAuthSessionStorage(): void {
  try {
    localStorage.removeItem(LOCAL_SESSION_KEY);
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

function markSessionExpiredNotice(): void {
  try {
    sessionStorage.setItem(SESSION_EXPIRED_NOTICE_KEY, '1');
  } catch {
    // ignore
  }
}

function clearSessionExpiredNotice(): void {
  try {
    sessionStorage.removeItem(SESSION_EXPIRED_NOTICE_KEY);
  } catch {
    // ignore
  }
}

async function hashLocalPassword(password: string, salt: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(`${salt}:${password}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let hash = 0;
  const input = `${salt}:${password}`;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return `fb_${Math.abs(hash).toString(16)}`;
}

function generateSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function readLocalAccounts(): LocalAccountRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalAccounts(accounts: LocalAccountRecord[]): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore storage quota errors
  }
}

function buildLocalUser(profile: Profile): User {
  return {
    id: profile.id,
    email: profile.email,
    app_metadata: {},
    user_metadata: {
      full_name: profile.full_name,
      phone: profile.phone,
      role: profile.role,
    },
    aud: 'authenticated',
    created_at: profile.created_at,
  } as User;
}

function trackMemberServer(
  profile: Pick<Profile, 'id' | 'full_name' | 'email' | 'phone' | 'role' | 'status'>,
  isRegistration: boolean,
  explicitReferralCode?: string
): void {
  if (typeof fetch === 'undefined' || !profile.id) return;
  const candidateRef = explicitReferralCode
    ? normalizeReferralCodeInput(explicitReferralCode)
    : isRegistration
    ? getPendingReferralCode() || undefined
    : undefined;

  fetch('/api/members/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: profile.id,
      fullName: profile.full_name,
      email: profile.email,
      phone: profile.phone,
      role: profile.role,
      status: profile.status,
      isRegistration,
      referralCode: candidateRef,
      fingerprint: candidateRef ? getClientDeviceFingerprint() : undefined,
    }),
  })
    .then((r) => r.json().catch(() => null))
    .then((json) => {
      if (candidateRef && json?.referralBinding) {
        const code = json.referralBinding.reasonCode;
        if (code === 'bound' || code === 'already_bound' || code === 'self_referral') {
          clearPendingReferralCode();
        }
      }
    })
    .catch(() => {});
}

function formatSupabaseAuthError(err: unknown, fallbackMessage: string): string {
  const msg = String((err as any)?.message || err || '').trim();
  const lower = msg.toLowerCase();
  if (!msg) return fallbackMessage;
  if (lower.includes('invalid path specified in request url')) {
    return "L'URL Supabase configurée sur l'hébergeur contient un chemin invalide (ex. /rest/v1 ou /auth/v1). Définissez VITE_SUPABASE_URL exactement sous la forme https://votre-projet.supabase.co puis redéployez.";
  }
  if (lower.includes('invalid api key') || lower.includes('no api key found')) {
    return "La clé publique Supabase (VITE_SUPABASE_ANON_KEY) est invalide ou incomplète dans les variables d'environnement Vercel.";
  }
  if (lower.includes('invalid login credentials') || lower.includes('invalid credentials')) {
    return 'Adresse e-mail ou mot de passe incorrect.';
  }
  if (lower.includes('email not confirmed')) {
    return "Votre adresse e-mail n'est pas encore confirmée. Vérifiez votre boîte mail (et les spams) puis cliquez sur le lien de confirmation.";
  }
  if (lower.includes('already registered') || lower.includes('already been registered')) {
    return 'Un compte existe déjà avec cette adresse e-mail.';
  }
  if (lower.includes('password should be at least')) {
    return 'Le mot de passe doit contenir au moins 6 caractères.';
  }
  if (lower.includes('too many requests') || lower.includes('rate limit')) {
    return 'Trop de tentatives de connexion. Veuillez patienter quelques instants avant de réessayer.';
  }
  return msg;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(() => hasAnyStoredAuthSession() && !hasSessionIdleExpired());
  const [cloudActive, setCloudActive] = useState(isSupabaseConfigured);
  const isExplicitAuthRef = useRef(false);

  const persistLocalSession = (nextUser: User, nextProfile: Profile) => {
    clearSessionExpiredNotice();
    writeLastActivityAt();
    setUser(nextUser);
    setProfile(nextProfile);
    setLoading(false);
    try {
      localStorage.setItem(
        LOCAL_SESSION_KEY,
        JSON.stringify({ user: nextUser, profile: nextProfile })
      );
    } catch {
      // ignore storage errors
    }
  };

  const restoreLocalSession = () => {
    try {
      const stored = localStorage.getItem(LOCAL_SESSION_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (isSupabaseConfigured && parsed?.user?.id === 'owner-admin-id' && !hasStoredSupabaseToken()) {
          localStorage.removeItem(LOCAL_SESSION_KEY);
          return;
        }
        setUser(parsed.user || null);
        setProfile(parsed.profile || null);
      }
    } catch {
      // ignore parse error
    }
  };

  const buildFallbackProfile = (userId: string, activeUser?: User | null): Profile => {
    const userEmail = (activeUser?.email || '').toLowerCase();
    const isOwner = userEmail === OWNER_EMAIL;
    return {
      id: userId,
      full_name:
        activeUser?.user_metadata?.full_name ||
        (isOwner ? 'Pétit SANDRINO' : activeUser?.email?.split('@')[0] || 'Membre'),
      email: activeUser?.email || '',
      phone: activeUser?.user_metadata?.phone || '',
      role: isOwner ? 'admin' : (activeUser?.user_metadata?.role || 'member'),
      status: 'active',
      created_at: activeUser?.created_at || new Date().toISOString(),
    };
  };

  const fetchProfile = async (userId: string, currentUser?: User | null): Promise<Profile> => {
    const activeUser = currentUser || user;
    const userEmail = (activeUser?.email || '').toLowerCase();
    const isOwner = userEmail === OWNER_EMAIL;
    const fallbackProfile = buildFallbackProfile(userId, activeUser);

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        if (
          error.code === 'PGRST205' ||
          error.message?.includes('schema cache') ||
          error.message?.includes('relation "public.profiles" does not exist')
        ) {
          console.warn(
            "Table 'profiles' non encore créée dans Supabase (PGRST205). Utilisation du profil local sécurisé."
          );
          setProfile(fallbackProfile);
          trackMemberServer(fallbackProfile, false);
          return fallbackProfile;
        } else if (error.code === 'PGRST116' || error.message?.includes('0 rows')) {
          try {
            const { data: inserted, error: insertErr } = await supabase
              .from('profiles')
              .upsert([fallbackProfile])
              .select()
              .single();

            if (!insertErr && inserted) {
              const typed = inserted as Profile;
              setProfile(typed);
              trackMemberServer(typed, false);
              return typed;
            }
          } catch {
            // fallback below
          }
          setProfile(fallbackProfile);
          trackMemberServer(fallbackProfile, false);
          return fallbackProfile;
        } else {
          setProfile(fallbackProfile);
          trackMemberServer(fallbackProfile, false);
          return fallbackProfile;
        }
      } else if (data) {
        const typed = data as Profile;
        if (isOwner && typed.role !== 'admin') {
          typed.role = 'admin';
          supabase.from('profiles').update({ role: 'admin' }).eq('id', userId).then();
        }
        setProfile(typed);
        trackMemberServer(typed, false);
        return typed;
      } else {
        setProfile(fallbackProfile);
        trackMemberServer(fallbackProfile, false);
        return fallbackProfile;
      }
    } catch {
      setProfile(fallbackProfile);
      return fallbackProfile;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    let subscription: { unsubscribe: () => void } | null = null;

    const attachAuthListener = () => {
      if (subscription || !active) return;
      const authListener = supabase.auth.onAuthStateChange((event, nextSession) => {
        if (!active) return;
        if (event === 'SIGNED_OUT') {
          if (isExplicitAuthRef.current) return;
          clearAllAuthSessionStorage();
          setSession(null);
          setUser(null);
          setProfile(null);
          setLoading(false);
          return;
        }

        if (isExplicitAuthRef.current) {
          if (nextSession?.user) {
            clearSessionExpiredNotice();
            writeLastActivityAt();
            setSession(nextSession);
            setUser(nextSession.user);
          }
          return;
        }

        const isSessionRecoveryOrRefresh =
          event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED';

        if (
          nextSession?.user &&
          isSessionRecoveryOrRefresh &&
          hasSessionIdleExpired()
        ) {
          markSessionExpiredNotice();
          clearAllAuthSessionStorage();
          supabase.auth.signOut({ scope: 'local' }).catch(() => {});
          setSession(null);
          setUser(null);
          setProfile(null);
          setLoading(false);
          return;
        }

        setSession(nextSession);
        if (nextSession?.user) {
          clearSessionExpiredNotice();
          writeLastActivityAt();
          setUser((prevUser) =>
            prevUser?.id === nextSession.user.id &&
            prevUser?.email === nextSession.user.email
              ? prevUser
              : nextSession.user
          );
          if (event === 'TOKEN_REFRESHED') {
            return;
          }
          setProfile((prevProfile) => {
            if (!prevProfile || prevProfile.id !== nextSession.user.id) {
              setLoading(true);
            }
            return prevProfile;
          });
          fetchProfile(nextSession.user.id, nextSession.user);
        } else {
          setUser(null);
          setProfile(null);
          setLoading(false);
        }
      });

      subscription = authListener.data.subscription;
    };

    const syncCloudSession = async () => {
      try {
        const {
          data: { session: initialSession },
        } = await supabase.auth.getSession();

        if (!active) return;

        if (initialSession?.user && hasSessionIdleExpired()) {
          markSessionExpiredNotice();
          clearAllAuthSessionStorage();
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
          setSession(null);
          setUser(null);
          setProfile(null);
          setLoading(false);
        } else if (initialSession?.user) {
          setSession(initialSession);
          setUser(initialSession.user);
          writeLastActivityAt();
          await fetchProfile(initialSession.user.id, initialSession.user);
        } else {
          // Aucune session JWT valide dans Supabase : purger tout ancien cache local sans jeton
          clearAllAuthSessionStorage();
          setSession(null);
          setUser(null);
          setProfile(null);
          setLoading(false);
        }
      } catch (err) {
        if (!active) return;
        if (isNetworkFetchError(err)) {
          markSupabaseOffline();
          setCloudActive(false);
          if (hasStoredSupabaseToken() || !isSupabaseConfigured) {
            restoreLocalSession();
          } else {
            clearAllAuthSessionStorage();
            setSession(null);
            setUser(null);
            setProfile(null);
          }
        }
        setLoading(false);
      }
      attachAuthListener();
    };

    const initAuth = async () => {
      const sessionPresentOnDisk = hasAnyStoredAuthSession();
      const expiredOnArrival = sessionPresentOnDisk && hasSessionIdleExpired();

      if (expiredOnArrival) {
        markSessionExpiredNotice();
        clearAllAuthSessionStorage();
        setUser(null);
        setProfile(null);
        setSession(null);
        setLoading(false);
        if (isSupabaseConfigured) {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        }
      } else if (sessionPresentOnDisk) {
        if (!readLastActivityAt()) {
          writeLastActivityAt();
        }
        // Restore cached local session immediately for instant UI render while syncing cloud
        restoreLocalSession();
      } else {
        setLoading(false);
      }

      if (isSupabaseConfigured) {
        setCloudActive(true);
        if (!expiredOnArrival && sessionPresentOnDisk) {
          await syncCloudSession();
        } else {
          attachAuthListener();
        }
        return;
      }

      // Runtime hydration from /api/supabase-status without blocking initial public page render
      const reachable = await checkSupabaseHealth();
      if (!active) return;

      const effectiveCloud = reachable && isSupabaseConfigured;
      setCloudActive(effectiveCloud || isSupabaseConfigured);

      if (!isSupabaseConfigured) {
        if (!expiredOnArrival && hasAnyStoredAuthSession()) {
          writeLastActivityAt();
        }
        setLoading(false);
        return;
      }

      if (!expiredOnArrival && sessionPresentOnDisk) {
        await syncCloudSession();
      } else {
        attachAuthListener();
      }
    };

    void initAuth();

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, []);

  // Enforce 2-hour inactivity/absence expiration whenever member returns or stays idle
  useEffect(() => {
    if (!user) return;

    let lastRecorded = readLastActivityAt() || Date.now();
    if (!readLastActivityAt()) {
      writeLastActivityAt(lastRecorded);
    }

    const expireNow = async () => {
      markSessionExpiredNotice();
      clearAllAuthSessionStorage();
      setUser(null);
      setProfile(null);
      setSession(null);
      if (isSupabaseConfigured) {
        try {
          await supabase.auth.signOut();
        } catch {
          // ignore
        }
      }
    };

    const handleReturnOrCheck = () => {
      if (hasSessionIdleExpired()) {
        void expireNow();
        return;
      }
      const now = Date.now();
      lastRecorded = now;
      writeLastActivityAt(now);
    };

    const handleUserActivity = () => {
      const now = Date.now();
      if (hasSessionIdleExpired(now)) {
        void expireNow();
        return;
      }
      if (now - lastRecorded >= 15_000) {
        lastRecorded = now;
        writeLastActivityAt(now);
      }
    };

    const handleLeave = () => {
      if (!hasSessionIdleExpired()) {
        const now = Date.now();
        lastRecorded = now;
        writeLastActivityAt(now);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        handleLeave();
      } else if (document.visibilityState === 'visible') {
        handleReturnOrCheck();
      }
    };

    window.addEventListener('pointerdown', handleUserActivity, { passive: true });
    window.addEventListener('keydown', handleUserActivity, { passive: true });
    window.addEventListener('scroll', handleUserActivity, { passive: true });
    window.addEventListener('touchstart', handleUserActivity, { passive: true });
    window.addEventListener('focus', handleReturnOrCheck);
    window.addEventListener('pageshow', handleReturnOrCheck);
    window.addEventListener('pagehide', handleLeave);
    window.addEventListener('beforeunload', handleLeave);
    document.addEventListener('visibilitychange', handleVisibility);

    const intervalId = window.setInterval(() => {
      if (hasSessionIdleExpired()) {
        void expireNow();
      }
    }, 30_000);

    return () => {
      window.removeEventListener('pointerdown', handleUserActivity);
      window.removeEventListener('keydown', handleUserActivity);
      window.removeEventListener('scroll', handleUserActivity);
      window.removeEventListener('touchstart', handleUserActivity);
      window.removeEventListener('focus', handleReturnOrCheck);
      window.removeEventListener('pageshow', handleReturnOrCheck);
      window.removeEventListener('pagehide', handleLeave);
      window.removeEventListener('beforeunload', handleLeave);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [user]);

  const loginLocally = async (normalizedEmail: string, password: string): Promise<AuthResult> => {
    const accounts = readLocalAccounts();
    const existing = accounts.find((a) => a.email.toLowerCase() === normalizedEmail);

    if (existing) {
      const candidateHash = await hashLocalPassword(password, existing.salt);
      if (candidateHash !== existing.passwordHash) {
        throw new Error('Mot de passe incorrect pour ce compte.');
      }
      if (existing.status !== 'active' && existing.email.toLowerCase() !== OWNER_EMAIL) {
        throw new Error('Ce compte est actuellement inactif. Veuillez contacter le support SANDRINO.');
      }
      const nextProfile: Profile = {
        id: existing.id,
        full_name: existing.full_name,
        email: existing.email,
        phone: existing.phone,
        role: existing.email.toLowerCase() === OWNER_EMAIL ? 'admin' : existing.role,
        status: existing.status,
        created_at: existing.created_at,
      };
      const nextUser = buildLocalUser(nextProfile);
      persistLocalSession(nextUser, nextProfile);
      trackMemberServer(nextProfile, false);
      return { user: nextUser, profile: nextProfile };
    }

    if (normalizedEmail === OWNER_EMAIL) {
      const salt = generateSalt();
      const passwordHash = await hashLocalPassword(password, salt);
      const ownerRecord: LocalAccountRecord = {
        id: 'owner-admin-id',
        full_name: 'Pétit SANDRINO',
        email: OWNER_EMAIL,
        phone: '+22892395727',
        role: 'admin',
        status: 'active',
        salt,
        passwordHash,
        created_at: new Date().toISOString(),
      };
      writeLocalAccounts([ownerRecord, ...accounts]);
      const ownerProfile: Profile = {
        id: ownerRecord.id,
        full_name: ownerRecord.full_name,
        email: ownerRecord.email,
        phone: ownerRecord.phone,
        role: 'admin',
        status: 'active',
        created_at: ownerRecord.created_at,
      };
      const ownerUser = buildLocalUser(ownerProfile);
      persistLocalSession(ownerUser, ownerProfile);
      trackMemberServer(ownerProfile, false);
      return { user: ownerUser, profile: ownerProfile };
    }

    throw new Error(
      "Aucun compte trouvé avec cet e-mail. Cliquez sur « S'inscrire gratuitement » pour créer votre compte."
    );
  };

  const loginWithCredentials = async (email: string, password: string): Promise<AuthResult> => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      throw new Error('Veuillez saisir votre adresse e-mail et votre mot de passe.');
    }

    let useCloud = cloudActive || isSupabaseConfigured;
    if (!useCloud) {
      const reachable = await checkSupabaseHealth();
      useCloud = reachable && isSupabaseConfigured;
      if (useCloud) {
        setCloudActive(true);
      }
    }

    if (useCloud) {
      isExplicitAuthRef.current = true;
      setLoading(true);
      clearSessionExpiredNotice();
      writeLastActivityAt();
      try {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });

        if (authError) {
          if (isNetworkFetchError(authError)) {
            setLoading(false);
            throw new Error(
              "Connexion au serveur d'authentification Supabase impossible. Vérifiez votre connexion internet et réessayez."
            );
          }
          if (!user) {
            try {
              localStorage.removeItem(LAST_ACTIVITY_KEY);
            } catch {
              // ignore
            }
          }
          setLoading(false);
          throw new Error(
            formatSupabaseAuthError(authError, 'Identifiants incorrects ou erreur de connexion.')
          );
        }

        if (!data.user || !data.session?.access_token) {
          if (!user) {
            try {
              localStorage.removeItem(LAST_ACTIVITY_KEY);
            } catch {
              // ignore
            }
          }
          setLoading(false);
          throw new Error('Identifiants incorrects ou session Supabase non créée.');
        }

        clearSessionExpiredNotice();
        writeLastActivityAt();
        setSession(data.session);
        setUser(data.user);
        const loadedProfile = await fetchProfile(data.user.id, data.user);
        return { user: data.user, profile: loadedProfile };
      } catch (err) {
        if (isNetworkFetchError(err)) {
          setLoading(false);
          throw new Error(
            "Connexion au serveur d'authentification Supabase impossible. Vérifiez votre connexion internet et réessayez."
          );
        }
        setLoading(false);
        throw err;
      } finally {
        isExplicitAuthRef.current = false;
      }
    }

    return await loginLocally(normalizedEmail, password);
  };

  const registerLocally = async ({
    fullName,
    email,
    phone,
    password,
    referralCode,
  }: RegisterParams): Promise<{ needsEmailConfirmation: boolean }> => {
    const normalizedEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();

    const accounts = readLocalAccounts();
    if (accounts.some((a) => a.email.toLowerCase() === normalizedEmail)) {
      throw new Error('Un compte existe déjà avec cette adresse e-mail.');
    }

    const isOwner = normalizedEmail === OWNER_EMAIL;
    const salt = generateSalt();
    const passwordHash = await hashLocalPassword(password, salt);
    const newRecord: LocalAccountRecord = {
      id: isOwner ? 'owner-admin-id' : `member-${Date.now()}`,
      full_name: cleanName || (isOwner ? 'Pétit SANDRINO' : 'Membre'),
      email: normalizedEmail,
      phone: cleanPhone,
      role: isOwner ? 'admin' : 'member',
      status: 'active',
      salt,
      passwordHash,
      created_at: new Date().toISOString(),
    };

    writeLocalAccounts([newRecord, ...accounts]);

    const newProfile: Profile = {
      id: newRecord.id,
      full_name: newRecord.full_name,
      email: newRecord.email,
      phone: newRecord.phone,
      role: newRecord.role,
      status: newRecord.status,
      created_at: newRecord.created_at,
    };
    const newUser = buildLocalUser(newProfile);
    persistLocalSession(newUser, newProfile);
    trackMemberServer(newProfile, true, referralCode);
    return { needsEmailConfirmation: false };
  };

  const registerMember = async (
    params: RegisterParams
  ): Promise<{ needsEmailConfirmation: boolean }> => {
    const normalizedEmail = params.email.trim().toLowerCase();
    const cleanName = params.fullName.trim();
    const cleanPhone = params.phone.trim();

    let useCloud = cloudActive || isSupabaseConfigured;
    if (!useCloud) {
      const reachable = await checkSupabaseHealth();
      useCloud = reachable && isSupabaseConfigured;
      if (useCloud) {
        setCloudActive(true);
      }
    }

    if (useCloud) {
      isExplicitAuthRef.current = true;
      clearSessionExpiredNotice();
      writeLastActivityAt();
      try {
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password: params.password,
          options: {
            data: {
              full_name: cleanName,
              phone: cleanPhone,
            },
          },
        });

        if (authError) {
          if (isNetworkFetchError(authError)) {
            throw new Error(
              "Connexion au serveur d'authentification Supabase impossible. Vérifiez votre connexion internet et réessayez."
            );
          }
          throw new Error(
            formatSupabaseAuthError(authError, "Impossible de créer le compte pour le moment.")
          );
        }

        if (authData.user) {
          const isOwner = normalizedEmail === OWNER_EMAIL;
          const { error: profileError } = await supabase.from('profiles').insert([
            {
              id: authData.user.id,
              full_name: cleanName,
              email: normalizedEmail,
              phone: cleanPhone,
              role: isOwner ? 'admin' : 'member',
              status: 'active',
            },
          ]);

          if (profileError && profileError.code !== '23505') {
            console.error('Profile creation error:', profileError);
          }

          trackMemberServer(
            {
              id: authData.user.id,
              full_name: cleanName || normalizedEmail.split('@')[0],
              email: normalizedEmail,
              phone: cleanPhone,
              role: isOwner ? 'admin' : 'member',
              status: 'active',
            },
            true,
            params.referralCode
          );

          if (authData.session) {
            clearSessionExpiredNotice();
            writeLastActivityAt();
            setSession(authData.session);
            setUser(authData.user);
            await fetchProfile(authData.user.id, authData.user);
            return { needsEmailConfirmation: false };
          }
        }

        return { needsEmailConfirmation: true };
      } catch (err) {
        if (isNetworkFetchError(err)) {
          throw new Error(
            "Connexion au serveur d'authentification Supabase impossible. Vérifiez votre connexion internet et réessayez."
          );
        }
        throw err;
      } finally {
        isExplicitAuthRef.current = false;
      }
    }

    return await registerLocally(params);
  };

  const updateLocalProfile = (updates: { full_name: string; phone: string }) => {
    if (!profile || !user) return;
    const nextProfile: Profile = {
      ...profile,
      full_name: updates.full_name,
      phone: updates.phone,
    };
    const nextUser = buildLocalUser(nextProfile);
    persistLocalSession(nextUser, nextProfile);

    const accounts = readLocalAccounts();
    const idx = accounts.findIndex(
      (a) => a.id === profile.id || a.email.toLowerCase() === profile.email.toLowerCase()
    );
    if (idx !== -1) {
      accounts[idx] = {
        ...accounts[idx],
        full_name: updates.full_name,
        phone: updates.phone,
      };
      writeLocalAccounts(accounts);
    }
  };

  const signOut = async () => {
    clearSessionExpiredNotice();
    clearAllAuthSessionStorage();
    if (cloudActive || isSupabaseConfigured) {
      try {
        await supabase.auth.signOut();
      } catch {
        // ignore network signOut error if Supabase unreachable
      }
    }
    setUser(null);
    setProfile(null);
    setSession(null);
  };

  const refreshProfile = async () => {
    if (user && cloudActive) {
      await fetchProfile(user.id, user);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        session,
        loading,
        signOut,
        refreshProfile,
        loginWithCredentials,
        registerMember,
        updateLocalProfile,
        isConfigured: cloudActive || isSupabaseConfigured,
        hasCloudSession: Boolean(session?.access_token),
        hasUnreachableCloudConfig: isSupabaseConfigured && !cloudActive,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
