import { LOCAL_CURRENCY_HEADER } from '@healthbingo/domain';
import { API_BASE_URL } from '../config';
import { useAuthStore } from '../store/auth.store';
import { parseJsonSafe } from './parse-json';

const REFRESH_REJECTED = 'Token refresh failed';

const refreshToken = async () => {
  const { refreshToken: currentRefreshToken, token } = useAuthStore.getState();

  if (!currentRefreshToken) {
    throw new Error('No refresh token available');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth/refresh-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Refresh-token': currentRefreshToken,
        Authorization: `Bearer ${token}`,
      },
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error
        ? error.message
        : 'Network request failed. Please check your connection.';
    throw new Error(errorMessage);
  }

  if (!response.ok) {
    useAuthStore.getState().reset();
    throw new Error(REFRESH_REJECTED);
  }

  const { data } = await parseJsonSafe(response);
  return data;
};

export const apiFetch = async (
  url: string,
  method: string,
  body: any,
  multipart: boolean = false,
  retryCount = 0
): Promise<any> => {
  const { token, refreshToken: currentRefreshToken } = useAuthStore.getState();

  if (!token) {
    throw new Error('No authentication token available');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${url}`, {
      method,
      headers: {
        'Content-Type': multipart ? 'multipart/form-data' : 'application/json',
        Authorization: `Bearer ${token}`,
        [LOCAL_CURRENCY_HEADER]: '1',
      },
      body:
        method === 'GET'
          ? undefined
          : body
          ? multipart
            ? (body as unknown as FormData)
            : JSON.stringify(body)
          : undefined,
    });
  } catch (error) {
    if (
      error instanceof TypeError &&
      error.message.includes('Network request failed')
    ) {
      const networkError = new Error(
        'Network request failed. Please check your connection and ensure the server is running.'
      );
      networkError.name = 'NetworkError';
      throw networkError;
    }
    const errorMessage =
      error instanceof Error
        ? error.message
        : 'Network request failed. Please check your connection.';
    throw new Error(errorMessage);
  }

  if (!response.ok) {
    if (response.status === 401 && retryCount === 0 && currentRefreshToken) {
      let newTokens;
      try {
        newTokens = await refreshToken();
      } catch (error) {
        if (error instanceof Error && error.message === REFRESH_REJECTED) {
          throw new Error('Session expired. Please login again.');
        }
        throw error;
      }

      useAuthStore.getState().setToken(newTokens.token);
      useAuthStore.getState().setRefreshToken(newTokens.refreshToken);

      return apiFetch(url, method, body, multipart, 1);
    }

    try {
      const { data, error } = await parseJsonSafe(response);
      const message =
        (data && (data.message as string)) ||
        (error && (error.message as string)) ||
        `Request failed with status ${response.status}`;
      throw new Error(message);
    } catch (parseError) {
      if (parseError instanceof Error && parseError.message) {
        throw parseError;
      }
      throw new Error(`Request failed with status ${response.status}`);
    }
  }

  const { data } = await parseJsonSafe(response);
  return data;
};
