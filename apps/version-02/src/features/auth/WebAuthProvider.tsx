import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { OrderSummary, ProfileRecord, SaveProfileInput, WebAuthSession } from '../account/types';
import { clearWebCheckoutDraft } from '../../lib/webCheckoutDraft';
import { getSupabaseConfigError, isSupabaseConfigured } from '../../lib/supabaseConfig';

type WebAuthContextValue = {
  authReady: boolean;
  isConfigured: boolean;
  configError: string | null;
  isDialogOpen: boolean;
  session: WebAuthSession | null;
  profile: ProfileRecord | null;
  orders: OrderSummary[];
  openAccountDialog: () => void;
  closeAccountDialog: () => void;
  requestEmailOtp: (email: string) => Promise<void>;
  confirmEmailOtp: (email: string, token: string) => Promise<void>;
  saveProfile: (input: Omit<SaveProfileInput, 'userId' | 'email'>) => Promise<ProfileRecord>;
  refreshOrders: () => Promise<void>;
  signOut: () => Promise<void>;
  adminVerifiedUserId: string | null;
  confirmAdminEmailOtp: (email: string, token: string) => Promise<void>;
  clearAdminVerification: () => void;
};

const WebAuthContext = createContext<WebAuthContextValue | undefined>(undefined);
const loadWebAccountService = () => import('../../services/webAccount');

export function WebAuthProvider({ children }: { children: ReactNode }) {
  const configured = isSupabaseConfigured();
  const configError = configured ? null : getSupabaseConfigError();
  const [authReady, setAuthReady] = useState(!configured);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [session, setSession] = useState<WebAuthSession | null>(null);
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [adminVerifiedUserId, setAdminVerifiedUserId] = useState<string | null>(null);
  const clearAdminVerification = useCallback(() => setAdminVerifiedUserId(null), []);
  const accountLoadVersion = useRef(0);

  const loadAccountData = useCallback(async (activeSession: WebAuthSession | null) => {
    const version = ++accountLoadVersion.current;
    if (!activeSession?.userId) {
      setProfile(null);
      setOrders([]);
      return;
    }

    const { listUserOrders, loadUserProfile } = await loadWebAccountService();
    const [profileData, orderData] = await Promise.allSettled([
      loadUserProfile(activeSession.userId),
      listUserOrders(activeSession.userId),
    ]);

    if (version !== accountLoadVersion.current) return;
    setProfile(profileData.status === 'fulfilled' ? profileData.value : null);
    setOrders(orderData.status === 'fulfilled' ? orderData.value : []);
  }, []);

  useEffect(() => {
    if (!configured) {
      return undefined;
    }

    let isActive = true;
    let unsubscribe: (() => void) | undefined;

    void loadWebAccountService()
      .then(async ({ getCurrentWebSession, subscribeToWebAuthChanges }) => {
        const currentSession = await getCurrentWebSession();
        if (!isActive) {
          return;
        }

        setSession(currentSession);
        await loadAccountData(currentSession);

        if (!isActive) {
          return;
        }

        unsubscribe = subscribeToWebAuthChanges((_, nextSession) => {
          if (!isActive) {
            return;
          }

          setSession(nextSession);
          // Run outside Supabase's auth callback lock before calling getUser.
          window.setTimeout(() => {
            if (isActive) void loadAccountData(nextSession);
          }, 0);
          setAuthReady(true);
        });
      })
      .catch(() => {
        if (!isActive) {
          return;
        }

        setSession(null);
        setProfile(null);
        setOrders([]);
      })
      .finally(() => {
        if (isActive) {
          setAuthReady(true);
        }
      });

    return () => {
      isActive = false;
      unsubscribe?.();
    };
  }, [configured, loadAccountData]);

  const value = useMemo<WebAuthContextValue>(() => ({
    authReady,
    isConfigured: configured,
    configError,
    isDialogOpen,
    session,
    profile,
    orders,
    adminVerifiedUserId,
    clearAdminVerification,
    async confirmAdminEmailOtp(email, token) {
      setAdminVerifiedUserId(null);
      const { PRODUCT_ADMIN_EMAIL, isCurrentUserProductAdmin } = await import('../../services/productAdmin');
      if (email.trim().toLowerCase() !== PRODUCT_ADMIN_EMAIL) throw new Error('هذا البريد غير مصرح له بدخول الإدارة.');
      const { verifyWebEmailOtp, getCurrentWebSession } = await loadWebAccountService();
      await verifyWebEmailOtp(email.trim().toLowerCase(), token.trim());
      const currentSession = await getCurrentWebSession();
      if (!currentSession?.email || !(await isCurrentUserProductAdmin(currentSession.email))) throw new Error('الحساب لا يملك صلاحية الإدارة.');
      setSession(currentSession);
      setAdminVerifiedUserId(currentSession.userId);
      await loadAccountData(currentSession);
    },
    openAccountDialog() {
      if (!configured) {
        return;
      }

      setIsDialogOpen(true);
    },
    closeAccountDialog() {
      setIsDialogOpen(false);
    },
    async requestEmailOtp(email: string) {
      const { sendWebEmailOtp } = await loadWebAccountService();
      await sendWebEmailOtp(email.trim().toLowerCase());
    },
    async confirmEmailOtp(email: string, token: string) {
      const { getCurrentWebSession, verifyWebEmailOtp } = await loadWebAccountService();
      await verifyWebEmailOtp(email.trim().toLowerCase(), token.trim());
      const currentSession = await getCurrentWebSession();
      setSession(currentSession);
      await loadAccountData(currentSession);
    },
    async saveProfile(input: Omit<SaveProfileInput, 'userId' | 'email'>) {
      if (!session?.userId || !session.email) {
        throw new Error('No authenticated account is available.');
      }

      const { upsertUserProfile } = await loadWebAccountService();
      const nextProfile = await upsertUserProfile({
        ...input,
        userId: session.userId,
        email: session.email,
      });

      setProfile(nextProfile);
      return nextProfile;
    },
    async refreshOrders() {
      if (!session?.userId) {
        setOrders([]);
        return;
      }

      const { listUserOrders } = await loadWebAccountService();
      setOrders(await listUserOrders(session.userId));
    },
    async signOut() {
      setAdminVerifiedUserId(null);
      const { signOutWebAccount } = await loadWebAccountService();
      await signOutWebAccount();
      clearWebCheckoutDraft();
      setSession(null);
      setProfile(null);
      setOrders([]);
      setIsDialogOpen(false);
    },
  }), [adminVerifiedUserId, clearAdminVerification, authReady, configured, configError, isDialogOpen, loadAccountData, orders, profile, session]);

  return (
    <WebAuthContext.Provider value={value}>
      {children}
    </WebAuthContext.Provider>
  );
}

export function useWebAuth() {
  const context = useContext(WebAuthContext);
  if (!context) {
    throw new Error('useWebAuth must be used within a WebAuthProvider.');
  }

  return context;
}
