import axios from 'axios';

/**
 * The message to show a user for a failed request: the API's own message when it sent one
 * (they are written to be shown), otherwise the fallback.
 */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return 'Cannot reach the server. Check your connection and try again.';
    const message = (error.response.data as { message?: unknown } | undefined)?.message;
    if (typeof message === 'string' && message.trim()) return message;
    if (error.response.status === 403) return 'You do not have permission to do that.';
    if (error.response.status === 429) return 'Too many attempts. Please wait a minute and try again.';
  }
  return fallback;
}

export function getErrorStatus(error: unknown): number | undefined {
  return axios.isAxiosError(error) ? error.response?.status : undefined;
}
