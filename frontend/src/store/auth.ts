import { create } from "zustand";

import { api, tokenStore } from "../lib/api";
import { ws } from "../lib/ws";
import type { AuthResponse, User } from "../types";

interface AuthState {
  user: User | null;
  loading: boolean;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setSession: (accessToken: string, refreshToken?: string) => Promise<User | null>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  loading: false,
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    const token = tokenStore.get();
    if (!token) {
      set({ hydrated: true });
      return;
    }
    set({ loading: true });
    try {
      const user = await api.get<User>("/auth/me");
      ws.connect(token);
      set({ user, loading: false, hydrated: true });
    } catch {
      tokenStore.clear();
      set({ user: null, loading: false, hydrated: true });
    }
  },

  setSession: async (accessToken, refreshToken) => {
    tokenStore.set(accessToken);
    if (refreshToken) tokenStore.setRefresh(refreshToken);
    try {
      const user = await api.get<User>("/auth/me");
      ws.connect(accessToken);
      set({ user, hydrated: true });
      return user;
    } catch {
      tokenStore.clear();
      set({ user: null, hydrated: true });
      return null;
    }
  },

  login: async (email, password) => {
    set({ loading: true });
    try {
      const data = await api.post<AuthResponse>(
        "/auth/login",
        { email, password },
        { auth: false },
      );
      tokenStore.set(data.tokens.access_token);
      tokenStore.setRefresh(data.tokens.refresh_token);
      ws.connect(data.tokens.access_token);
      set({ user: data.user, loading: false, hydrated: true });
    } finally {
      set((s) => ({ ...s, loading: false }));
    }
  },

  register: async (email, password, name) => {
    set({ loading: true });
    try {
      const data = await api.post<AuthResponse>(
        "/auth/register",
        { email, password, name },
        { auth: false },
      );
      tokenStore.set(data.tokens.access_token);
      tokenStore.setRefresh(data.tokens.refresh_token);
      ws.connect(data.tokens.access_token);
      set({ user: data.user, loading: false, hydrated: true });
    } finally {
      set((s) => ({ ...s, loading: false }));
    }
  },

  logout: () => {
    tokenStore.clear();
    ws.disconnect();
    set({ user: null });
  },
}));
