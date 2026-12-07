import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

const SESSION_HINT_KEY = "ag_session_hint";

let inMemoryToken: string | null = null;
let inFlightRefreshPromise: Promise<RefreshSessionPayload> | null = null;

export interface RefreshSessionPayload {
  access_token: string;
  token_type?: string;
  expires_in?: number;
  user?: unknown;
}

export function hasSessionHint(): boolean {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(SESSION_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

export function setSessionHint(active: boolean): void {
  try {
    if (typeof window === "undefined") return;
    if (active) {
      window.localStorage.setItem(SESSION_HINT_KEY, "1");
    } else {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage restriction errors in sandboxed frames/tests
  }
}

export function getAccessToken(): string | null {
  return inMemoryToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryToken = token;
}

export function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "response" in err) {
    const resp = (err as { response?: { data?: unknown } }).response;
    const data = resp?.data;
    if (data && typeof data === "object") {
      const obj = data as {
        error?: { message?: unknown };
        detail?: unknown;
        message?: unknown;
      };
      if (obj.error && typeof obj.error.message === "string" && obj.error.message.trim()) {
        return obj.error.message;
      }
      if (typeof obj.detail === "string" && obj.detail.trim()) {
        return obj.detail;
      }
      if (typeof obj.message === "string" && obj.message.trim()) {
        return obj.message;
      }
    }
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "/api/v1"
).replace(/\/+$/, "");

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (inMemoryToken && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${inMemoryToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => {
    const contentType = String(response.headers?.["content-type"] || "");
    if (
      typeof response.data === "string" &&
      (response.data.trim().startsWith("<!DOCTYPE html") ||
        response.data.trim().startsWith("<html") ||
        contentType.includes("text/html"))
    ) {
      throw new Error(
        "API service returned HTML fallback instead of JSON. Ensure the backend is running and the API proxy is configured."
      );
    }
    return response;
  },
  async (error: AxiosError) => {
    if (
      error.response &&
      typeof error.response.data === "string" &&
      (error.response.data.trim().startsWith("<!DOCTYPE html") ||
        error.response.data.trim().startsWith("<html"))
    ) {
      error.message =
        "API service unreachable or route not found via dev proxy (HTML response received).";
    }

    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };

    if (!originalRequest) {
      return Promise.reject(error);
    }

    const isAuthRoute =
      originalRequest.url?.includes("/auth/login") ||
      originalRequest.url?.includes("/auth/register") ||
      originalRequest.url?.includes("/auth/refresh");

    if (error.response?.status === 401 && !originalRequest._retry && !isAuthRoute) {
      originalRequest._retry = true;
      try {
        const data = await refreshSessionCookie();
        if (data?.access_token) {
          originalRequest.headers.Authorization = `Bearer ${data.access_token}`;
          return apiClient(originalRequest);
        }
        setAccessToken(null);
        setSessionHint(false);
        return Promise.reject(error);
      } catch (refreshErr) {
        setAccessToken(null);
        setSessionHint(false);
        return Promise.reject(refreshErr);
      }
    }

    return Promise.reject(error);
  }
);

export async function refreshSessionCookie(): Promise<RefreshSessionPayload> {
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }
  inFlightRefreshPromise = apiClient
    .post<RefreshSessionPayload>("/auth/refresh", {}, { withCredentials: true })
    .then((response) => {
      const token = response.data?.access_token;
      if (!token) {
        throw new Error("Refresh returned no token");
      }
      setAccessToken(token);
      setSessionHint(true);
      return response.data;
    })
    .catch((err) => {
      setAccessToken(null);
      setSessionHint(false);
      throw err;
    })
    .finally(() => {
      inFlightRefreshPromise = null;
    });
  return inFlightRefreshPromise;
}
