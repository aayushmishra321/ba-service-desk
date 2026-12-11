// Email bodies. Pure functions (no I/O) so they can be unit-tested. User-supplied text is HTML-escaped.

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function passwordResetEmail(input: { name: string; link: string; expiresInMinutes: number }) {
  const name = escapeHtml(input.name);
  const link = escapeHtml(input.link);
  const minutes = input.expiresInMinutes;
  const subject = 'Reset your BA Service Desk password';
  const text = [
    `Hello ${input.name},`,
    '',
    'We received a request to reset the password for your Beyond Alliance Service Desk account.',
    `Open this link to choose a new password (it expires in ${minutes} minutes and can be used once):`,
    '',
    input.link,
    '',
    "If you didn't request this, you can ignore this email. Your password will not change.",
    '',
    'Beyond Alliance · Service Desk',
  ].join('\n');

  // Table-based layout and inline styles for broad email-client support.
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#eef2f9;font-family:Inter,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#14243d;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f9;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 12px 32px rgba(20,36,61,0.10);">
        <tr><td style="background:linear-gradient(165deg,#101c36,#1d3d68);background-color:#14243d;padding:28px 32px;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td style="font-size:26px;font-weight:800;letter-spacing:-0.5px;color:#ffffff;padding-right:14px;border-right:1px solid rgba(255,255,255,0.25);">B<span style="color:#a5b4fc;">A</span></td>
            <td style="padding-left:14px;">
              <div style="font-size:16px;font-weight:600;color:#ffffff;">Beyond Alliance</div>
              <div style="font-size:10px;font-weight:600;letter-spacing:3px;color:#a5b4fc;text-transform:uppercase;margin-top:3px;">Service Desk</div>
            </td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:32px;">
          <h1 style="margin:0 0 12px;font-size:22px;line-height:30px;color:#14243d;">Reset your password</h1>
          <p style="margin:0 0 12px;font-size:15px;line-height:24px;">Hello ${name},</p>
          <p style="margin:0 0 24px;font-size:15px;line-height:24px;color:#3b4a61;">We received a request to reset the password for your Beyond Alliance Service Desk account. Select the button below to choose a new password.</p>
          <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr><td style="border-radius:12px;background:#4263eb;">
            <a href="${link}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:12px;">Reset password</a>
          </td></tr></table>
          <p style="margin:0 0 8px;font-size:13px;line-height:20px;color:#56657c;">This link expires in <strong>${minutes} minutes</strong> and can be used only once.</p>
          <p style="margin:0 0 24px;font-size:13px;line-height:20px;color:#56657c;">If the button doesn't work, copy this address into your browser:<br><a href="${link}" style="color:#3451d1;word-break:break-all;">${link}</a></p>
          <p style="margin:0;padding:14px 16px;background:#f6f8fb;border-radius:12px;font-size:13px;line-height:20px;color:#56657c;">If you didn't request a password reset, you can safely ignore this email. Your password will not change.</p>
        </td></tr>
        <tr><td style="padding:18px 32px;border-top:1px solid #dce4ef;font-size:12px;color:#8a97ab;">Beyond Alliance · Service Desk. This is an automated message; please do not reply.</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, text, html };
}
