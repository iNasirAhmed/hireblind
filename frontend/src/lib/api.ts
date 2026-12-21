import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '../store/authStore';

export const api = axios.create({
  baseURL: '/api',
});

/** Endpoints that must never carry (or try to refresh) the user's access token. */
const PUBLIC_AUTH_PATHS = [
  '/auth/login', '/auth/refresh', '/auth/register', '/auth/accept-invite', '/auth/forgot-password', '/auth/reset-password',
  '/auth/providers', '/auth/email-code', '/auth/oauth/',
];

const isPublicAuthRequest = (url?: string) => !!url && PUBLIC_AUTH_PATHS.some((path) => url.includes(path));

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token && !isPublicAuthRequest(config.url)) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * A single in-flight refresh shared by every request that receives a 401, so concurrent
 * failures do not each spend (and race on) the refresh token.
 */
let refreshPromise: Promise<string> | null = null;

function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    const { refreshToken } = useAuthStore.getState();
    refreshPromise = (refreshToken
      ? api.post('/auth/refresh', { refreshToken }).then((res) => {
          const { accessToken, refreshToken: newRefreshToken, user } = res.data;
          useAuthStore.getState().setAuth(accessToken, newRefreshToken, user);
          return accessToken as string;
        })
      : Promise.reject(new Error('No refresh token'))
    ).finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

function redirectToLogin() {
  useAuthStore.getState().clearAuth();
  if (window.location.pathname !== '/login') {
    window.location.assign('/login');
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;

    if (error.response?.status !== 401 || !originalRequest || originalRequest._retry || isPublicAuthRequest(originalRequest.url)) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;
    try {
      const accessToken = await refreshAccessToken();
      originalRequest.headers.Authorization = `Bearer ${accessToken}`;
      return api(originalRequest);
    } catch {
      redirectToLogin();
      return Promise.reject(error);
    }
  }
);
