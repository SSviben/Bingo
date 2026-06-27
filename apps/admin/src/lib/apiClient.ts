import { API_BASE_URL } from '@/config';
import { useAuthStore } from '@/stores/authStore';

/**
 * Shared REST client for the admin dashboard.
 *
 * Every admin service talks to the bingo-backend REST API with the same rules:
 * attach the JWT Bearer token, transparently refresh an expired access token on
 * a 401 (once) and retry, redirect to /login when refresh is impossible, surface
 * the backend's error message on failure, and unwrap the conventional `{ data }`
 * envelope. This module is the single home for that boilerplate.
 */

function getAuthHeader(): Record<string, string> {
  const token = useAuthStore.getState().token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function redirectToLogin(): void {
  useAuthStore.getState().logout();
  window.location.href = '/login';
}

// Shared in-flight refresh so concurrent 401s trigger only one refresh call.
let refreshPromise: Promise<string> | null = null;

/**
 * Exchange the stored refresh token for a new access/refresh token pair.
 * Matches the backend contract: POST /api/auth/refresh-token with the (possibly
 * expired) access token as the Bearer and the refresh token in the Refresh-Token
 * header. Returns the new access token and updates the store.
 */
async function refreshAccessToken(): Promise<string> {
  const { token, refreshToken } = useAuthStore.getState();
  if (!refreshToken) {
    throw new Error('No refresh token available');
  }

  const response = await fetch(`${API_BASE_URL}/api/auth/refresh-token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token ?? ''}`,
      'Refresh-Token': refreshToken,
    },
  });

  if (!response.ok) {
    throw new Error('Token refresh failed');
  }

  const json = await response.json();
  const data = (json?.data ?? json) as { token: string; refreshToken: string };
  useAuthStore.getState().setTokens(data.token, data.refreshToken);
  return data.token;
}

async function execute(
  endpoint: string,
  options: RequestInit = {},
  allowRetry = true
): Promise<unknown> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeader(),
      ...options.headers,
    },
    ...options,
  });

  if (response.status === 401) {
    const canRefresh = !!useAuthStore.getState().refreshToken;

    if (allowRetry && canRefresh) {
      try {
        if (!refreshPromise) {
          refreshPromise = refreshAccessToken().finally(() => {
            refreshPromise = null;
          });
        }
        await refreshPromise;
        // Retry once with the refreshed token (getAuthHeader re-reads the store).
        return execute(endpoint, options, false);
      } catch {
        redirectToLogin();
        throw new Error('Session expired. Please login again.');
      }
    }

    redirectToLogin();
    throw new Error('Unauthorized');
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({
      message: 'An error occurred',
    }));
    throw new Error(
      errorData.error?.message || errorData.message || 'Request failed'
    );
  }

  return response.json();
}

/**
 * Make a request and return the unwrapped `data` field from the response
 * envelope. Falls back to the full body when the response is not wrapped.
 */
export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const json = (await execute(endpoint, options)) as { data?: T } & T;
  return (json?.data ?? json) as T;
}

/**
 * Make a request and return the full parsed JSON body untouched. Use this for
 * endpoints whose top-level response carries siblings to `data` (e.g. `pagination`).
 */
export async function apiRequestRaw<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  return (await execute(endpoint, options)) as T;
}
