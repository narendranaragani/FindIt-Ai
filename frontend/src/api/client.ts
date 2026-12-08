import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import { firebaseAuth } from '../lib/firebase';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000/api/v1';

/** Normalised error thrown by every API call. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (axios.isAxiosError(error)) {
    const err = error as AxiosError<{ error?: { code?: string; message?: string } }>;
    if (!err.response) {
      return new ApiError('Cannot reach the server. Check your connection and try again.', 0, 'NETWORK_ERROR');
    }
    const body = err.response.data?.error;
    return new ApiError(
      body?.message ?? 'Something went wrong. Please try again.',
      err.response.status,
      body?.code ?? 'UNKNOWN_ERROR'
    );
  }
  return new ApiError(error instanceof Error ? error.message : 'Unexpected error', 0, 'UNKNOWN_ERROR');
}

export const http = axios.create({ baseURL: API_BASE_URL, timeout: 60_000 });

// Attach a fresh Firebase ID token to every request (the SDK refreshes it when it is close to expiry).
http.interceptors.request.use(async (config) => {
  const user = firebaseAuth?.currentUser;
  if (user) {
    const token = await user.getIdToken();
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

/** Performs a request and returns the backend's `data` payload, throwing `ApiError` on failure. */
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  try {
    const response = await http.request<{ success: true; data: T }>(config);
    return response.data.data;
  } catch (error) {
    throw toApiError(error);
  }
}
