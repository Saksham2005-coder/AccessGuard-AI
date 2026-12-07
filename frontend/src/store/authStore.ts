import { create } from "zustand";
import {
  getMeApi,
  LoginCredentials,
  loginApi,
  logoutApi,
  refreshApi,
  RegisterCredentials,
  registerApi,
  User,
} from "../api/auth";
import {
  extractApiErrorMessage,
  getAccessToken,
  hasSessionHint,
  setAccessToken,
  setSessionHint,
} from "../api/client";

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (credentials: RegisterCredentials) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  clearError: () => void;
  setUser: (user: User | null) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  isAuthenticated: false,
  isLoading: true,
  error: null,

  clearError: () => set({ error: null }),

  setUser: (user) =>
    set({
      user,
      isAuthenticated: Boolean(user),
    }),

  login: async (credentials: LoginCredentials) => {
    set({ isLoading: true, error: null });
    try {
      const data = await loginApi(credentials);
      set({
        user: data.user,
        accessToken: data.access_token,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      });
    } catch (err: unknown) {
      const errorMessage = extractApiErrorMessage(err, "Invalid email or password.");
      set({
        isLoading: false,
        error: errorMessage,
        isAuthenticated: false,
        user: null,
        accessToken: null,
      });
      throw err;
    }
  },

  register: async (credentials: RegisterCredentials) => {
    set({ isLoading: true, error: null });
    try {
      await registerApi(credentials);
      // Automatically log in after registration
      const loginData = await loginApi({
        email: credentials.email,
        password: credentials.password,
      });
      set({
        user: loginData.user,
        accessToken: loginData.access_token,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      });
    } catch (err: unknown) {
      const errorMessage = extractApiErrorMessage(
        err,
        "Registration failed. Please check your details."
      );
      set({
        isLoading: false,
        error: errorMessage,
      });
      throw err;
    }
  },

  logout: async () => {
    try {
      await logoutApi();
    } catch {
      // Ignore network errors on logout
    } finally {
      setAccessToken(null);
      set({
        user: null,
        accessToken: null,
        isAuthenticated: false,
        isLoading: false,
        error: null,
      });
    }
  },

  checkAuth: async () => {
    if (get().isAuthenticated && get().user) {
      set({ isLoading: false });
      return;
    }
    if (!hasSessionHint() && !getAccessToken()) {
      set({
        user: null,
        accessToken: null,
        isAuthenticated: false,
        isLoading: false,
      });
      return;
    }
    set({ isLoading: true });
    try {
      // First attempt to refresh token via cookie (deduplicated)
      const tokenData = await refreshApi();
      set({
        user: tokenData.user,
        accessToken: tokenData.access_token,
        isAuthenticated: true,
        isLoading: false,
        error: null,
      });
    } catch {
      // Only probe /auth/me if an in-memory token already exists
      if (getAccessToken()) {
        try {
          const user = await getMeApi();
          set({
            user,
            isAuthenticated: true,
            isLoading: false,
            error: null,
          });
          return;
        } catch {
          // Fall through to unauthenticated state
        }
      }
      setAccessToken(null);
      setSessionHint(false);
      set({
        user: null,
        accessToken: null,
        isAuthenticated: false,
        isLoading: false,
      });
    }
  },
}));
