/**
 * Google sign-in configuration. The buttons are only shown when a client id is provided at
 * build time (VITE_GOOGLE_CLIENT_ID); see frontend/.env.example.
 */
const configuredClientId: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';

export const GOOGLE_SIGN_IN_ENABLED = configuredClientId.trim() !== '';

/**
 * Google's script throws when initialised with an empty client id, which would crash every
 * page that uses the sign-in hook. A placeholder keeps the hook inert when sign-in is disabled.
 */
export const GOOGLE_CLIENT_ID = GOOGLE_SIGN_IN_ENABLED ? configuredClientId : 'google-sign-in-disabled';
