// Unit tests for the pure parts of password recovery (no database, SMTP or HTTP).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { passwordResetEmail } from '../../lib/emailTemplates.ts';
import { RESET_TOKEN_PATTERN, generateResetToken, hashResetToken } from '../../lib/resetToken.ts';
import { ForgotPasswordSchema, ResetPasswordSchema, VerifyResetTokenSchema } from './passwordReset.schemas.ts';

describe('reset tokens', () => {
  it('are 256-bit random, URL-safe, unique, and only their SHA-256 hash is meant for storage', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const { token, tokenHash } = generateResetToken();
      assert.match(token, RESET_TOKEN_PATTERN);
      assert.match(tokenHash, /^[0-9a-f]{64}$/);
      assert.notEqual(tokenHash, token);
      assert.equal(hashResetToken(token), tokenHash);
      assert.equal(seen.has(token), false);
      seen.add(token);
    }
  });
});

describe('password reset email', () => {
  const mail = passwordResetEmail({ name: 'Ananya <script>alert(1)</script>', link: 'https://desk.example.com/reset-password?token=abc_DEF-123', expiresInMinutes: 15 });
  it('contains branding, the button link, the expiry and the ignore advice in both HTML and text', () => {
    assert.match(mail.subject, /Reset your BA Service Desk password/);
    for (const body of [mail.html, mail.text]) {
      assert.ok(body.includes('https://desk.example.com/reset-password?token=abc_DEF-123'));
      assert.match(body, /15 minutes/);
      assert.match(body, /ignore this email/);
      assert.match(body, /Beyond Alliance/);
    }
    assert.match(mail.html, /<a href="https:\/\/desk\.example\.com\/reset-password\?token=abc_DEF-123"[^>]*>Reset password<\/a>/);
  });
  it('HTML-escapes the user name', () => {
    assert.equal(mail.html.includes('<script>'), false);
    assert.ok(mail.html.includes('&lt;script&gt;'));
  });
});

describe('request validation', () => {
  const token = generateResetToken().token;
  it('normalises the email and rejects bad input or extra fields', () => {
    assert.equal(ForgotPasswordSchema.parse({ email: '  Admin@BA-Demo.test ' }).email, 'admin@ba-demo.test');
    assert.equal(ForgotPasswordSchema.safeParse({ email: 'not-an-email' }).success, false);
    assert.equal(ForgotPasswordSchema.safeParse({ email: 'a@b.co', role: 'ADMIN' }).success, false);
  });
  it('accepts only well-formed tokens', () => {
    assert.equal(VerifyResetTokenSchema.safeParse({ token }).success, true);
    for (const bad of ['', 'short', `${token}x`, token.replace(/.$/, '!'), '../../etc/passwd']) {
      assert.equal(VerifyResetTokenSchema.safeParse({ token: bad }).success, false, bad);
    }
  });
  it('enforces the password policy and matching confirmation', () => {
    assert.equal(ResetPasswordSchema.safeParse({ token, newPassword: 'NewPassw0rd!', confirmPassword: 'NewPassw0rd!' }).success, true);
    assert.equal(ResetPasswordSchema.safeParse({ token, newPassword: 'NewPassw0rd!', confirmPassword: 'Different1!' }).success, false);
    assert.equal(ResetPasswordSchema.safeParse({ token, newPassword: 'short1', confirmPassword: 'short1' }).success, false);
    assert.equal(ResetPasswordSchema.safeParse({ token, newPassword: 'nodigitshere', confirmPassword: 'nodigitshere' }).success, false);
  });
});
