import { create } from 'zustand';
import { localDb } from '../infrastructure/local/db';
import { ensureLocalDatabaseSeeded } from '../infrastructure/local/seedInitializer';
import { services } from '../infrastructure/serviceContainer';
import { ActorContext } from '../services/interfaces';
import { AppSettings, UserAccount } from '../types/domain';
import { generateId } from '../utils/reference';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}

interface AppState {
  initialized: boolean;
  actor: ActorContext;
  availableDemoUsers: UserAccount[];
  settings: AppSettings | null;
  theme: 'light' | 'dark';
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  unreadNotifications: number;
  pendingSyncCount: number;
  isOnline: boolean;
  dataVersion: number;
  toasts: ToastMessage[];

  initialize: () => Promise<void>;
  refreshMeta: () => Promise<void>;
  bumpDataVersion: () => void;
  switchDemoUser: (userId: string) => void;
  setTheme: (theme: 'light' | 'dark') => Promise<void>;
  toggleSidebar: () => void;
  setMobileNavOpen: (open: boolean) => void;
  setOnline: (online: boolean) => void;
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const DEFAULT_ACTOR: ActorContext = {
  id: 'usr-super-1',
  name: 'Elena Vance',
  role: 'super_admin',
};

function applyThemeToDom(theme: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  actor: DEFAULT_ACTOR,
  availableDemoUsers: [],
  settings: null,
  theme: 'light',
  sidebarCollapsed: false,
  mobileNavOpen: false,
  unreadNotifications: 0,
  pendingSyncCount: 0,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  dataVersion: 0,
  toasts: [],

  async initialize() {
    await ensureLocalDatabaseSeeded();
    const [settings, users, notifications, syncCount] = await Promise.all([
      services.settings.get(),
      services.users.list(),
      services.notifications.list(),
      localDb.syncQueue.where('status').equals('pending_local').count(),
    ]);

    const initialTheme = settings.theme ?? 'light';
    applyThemeToDom(initialTheme);

    const savedUserId = typeof window !== 'undefined' ? window.sessionStorage.getItem('meridian_demo_user_id') : null;
    const matchedUser = users.find((u) => u.id === savedUserId && u.status === 'active') ?? users[0];

    set({
      initialized: true,
      settings,
      availableDemoUsers: users,
      theme: initialTheme,
      unreadNotifications: notifications.filter((n) => !n.read).length,
      pendingSyncCount: syncCount,
      actor: matchedUser
        ? { id: matchedUser.id, name: matchedUser.name, role: matchedUser.role, customerId: matchedUser.customerId }
        : DEFAULT_ACTOR,
    });
  },

  async refreshMeta() {
    const [settings, users, notifications, syncCount] = await Promise.all([
      services.settings.get(),
      services.users.list(),
      services.notifications.list(),
      localDb.syncQueue.where('status').equals('pending_local').count(),
    ]);
    set({
      settings,
      availableDemoUsers: users,
      unreadNotifications: notifications.filter((n) => !n.read).length,
      pendingSyncCount: syncCount,
    });
  },

  bumpDataVersion() {
    set((s) => ({ dataVersion: s.dataVersion + 1 }));
    void get().refreshMeta();
  },

  switchDemoUser(userId: string) {
    const user = get().availableDemoUsers.find((u) => u.id === userId);
    if (!user) return;
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('meridian_demo_user_id', user.id);
    }
    set({
      actor: {
        id: user.id,
        name: user.name,
        role: user.role,
        customerId: user.customerId,
      },
      dataVersion: get().dataVersion + 1,
    });
    get().addToast({
      type: 'info',
      title: `Demo profile switched`,
      detail: `Viewing as ${user.name} (${user.role.replace(/_/g, ' ')})`,
    });
  },

  async setTheme(theme: 'light' | 'dark') {
    applyThemeToDom(theme);
    set({ theme });
    try {
      const currentSettings = get().settings;
      if (currentSettings) {
        await localDb.settings.update('singleton', { theme, updatedAt: new Date().toISOString() });
        set({ settings: { ...currentSettings, theme } });
      }
    } catch {
      // Non-blocking UI preference fallback
    }
  },

  toggleSidebar() {
    set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed }));
  },

  setMobileNavOpen(open: boolean) {
    set({ mobileNavOpen: open });
  },

  setOnline(online: boolean) {
    set({ isOnline: online });
  },

  addToast(toast) {
    const id = generateId();
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4500);
  },

  dismissToast(id: string) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));
