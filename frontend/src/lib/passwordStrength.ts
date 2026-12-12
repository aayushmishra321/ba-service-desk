// Live feedback for new passwords. The rules mirror the backend policy (10+ characters, a letter and
// a number); the backend enforces them regardless. Strength is guidance only.

export function passwordRequirements(password: string, confirm: string) {
  return [
    { key: 'length', label: 'At least 10 characters', met: password.length >= 10 },
    { key: 'letter', label: 'Contains a letter', met: /[A-Za-z]/.test(password) },
    { key: 'number', label: 'Contains a number', met: /[0-9]/.test(password) },
    { key: 'match', label: 'Both passwords match', met: password.length > 0 && password === confirm },
  ];
}

export const meetsPolicy = (p: string) => p.length >= 10 && p.length <= 128 && /[A-Za-z]/.test(p) && /[0-9]/.test(p);

const LABELS = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'] as const;

/** 0–4. Anything that fails the policy is at most "Weak". */
export function passwordStrength(password: string): { score: 0 | 1 | 2 | 3 | 4; label: (typeof LABELS)[number] } {
  if (!password) return { score: 0, label: LABELS[0] };
  let score = 0;
  if (password.length >= 10) score++;
  if (password.length >= 14) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  if (/^(.)\1+$/.test(password) || /^(?:password|12345|qwerty)/i.test(password)) score = 0;
  if (!meetsPolicy(password)) score = Math.min(score, 1);
  const s = Math.max(score, 1) as 1 | 2 | 3 | 4;
  return { score: s, label: LABELS[s] };
}
