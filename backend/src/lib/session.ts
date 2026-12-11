/** True when a token was issued before the user's last password change, so it must no longer work. */
export function issuedBeforePasswordChange(iatSeconds: number, passwordChangedAt: Date | null): boolean {
  return passwordChangedAt !== null && iatSeconds < Math.floor(passwordChangedAt.getTime() / 1000);
}
