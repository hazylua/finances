export const E2E_PASSWORD = "e2e sign-in passphrase";
export const E2E_PASSWORD_HASH =
  "scrypt:15:8:3:1Jn5XbZAafG9JG20xpFs1g:7D5OQ6rwm0NYrtg3h3ymw5rnxaRrXqWuS_VbNQtPRb8";

export const E2E_SETTINGS_ENCRYPTION_KEY = btoa(
  String.fromCharCode(...new Uint8Array(32).fill(42)),
);
