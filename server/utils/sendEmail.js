import nodemailer from 'nodemailer';

let cachedTransporter = null;
let cachedKey = '';

function emailConfig() {
  const host = String(process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure =
    process.env.SMTP_SECURE !== undefined ? process.env.SMTP_SECURE === 'true' : port === 465;
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').replace(/\s+/g, '');
  const fromName = String(process.env.SMTP_FROM_NAME || 'SonicBay').trim() || 'SonicBay';
  const clientUrl = String(process.env.CLIENT_URL || '')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');

  if (!user || !pass || !clientUrl) {
    throw new Error(
      'Email is not configured. Set SMTP_USER, SMTP_PASS, and CLIENT_URL in server/.env.',
    );
  }

  return { host, port, secure, user, pass, fromName, clientUrl };
}

function getTransporter() {
  const config = emailConfig();
  const key = `${config.host}|${config.port}|${config.secure}|${config.user}`;

  if (!cachedTransporter || cachedKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
    cachedKey = key;
  }

  return { transporter: cachedTransporter, config };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendPasswordResetLinkEmail({ to, name, resetUrl }) {
  const { transporter, config } = getTransporter();
  const safeName = escapeHtml(name || 'there');
  const safeUrl = escapeHtml(resetUrl);
  const greeting = name ? `Hi ${name},` : 'Hi there,';

  const html = `
    <div style="margin:0;padding:24px;background:#f5f3ff;font-family:Inter,Arial,Helvetica,sans-serif;color:#1b192e;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2dff5;border-radius:8px;overflow:hidden;">
        <tr>
          <td style="background:#131126;padding:20px 28px;">
            <span style="font-size:20px;font-weight:700;color:#ffffff;letter-spacing:-0.2px;">SonicBay</span>
            <span style="display:block;margin-top:4px;font-size:12px;letter-spacing:0.4px;color:#2dd4bf;text-transform:uppercase;">Headphones-only retail</span>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;">
            <h1 style="margin:0 0 12px;font-size:22px;line-height:30px;font-weight:700;color:#1b192e;">Reset your SonicBay password</h1>
            <p style="margin:0 0 12px;font-size:14px;line-height:22px;color:#464555;">${safeName}, we received a request to reset the password for your SonicBay account.</p>
            <p style="margin:0 0 22px;font-size:14px;line-height:22px;color:#464555;">Click the button below to create a new password.</p>
            <p style="margin:0 0 24px;text-align:center;">
              <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background:#2dd4bf;color:#0f0e1a;font-size:15px;font-weight:700;text-decoration:none;border-radius:4px;">Reset Password</a>
            </p>
            <p style="margin:0 0 8px;font-size:13px;line-height:20px;color:#464555;">If the button does not work, copy and paste this link into your browser:</p>
            <p style="margin:0 0 22px;padding:10px 12px;background:#f0ebff;border-radius:4px;font-size:12px;line-height:18px;color:#302e44;word-break:break-all;">${safeUrl}</p>
            <p style="margin:0 0 8px;font-size:13px;line-height:20px;color:#464555;">This link expires in 15 minutes and can be used once.</p>
            <p style="margin:0;font-size:13px;line-height:20px;color:#464555;">If you didn't request a password reset, you can safely ignore this email.</p>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 28px;background:#f5f3ff;border-top:1px solid #e2dff5;font-size:12px;line-height:18px;color:#464555;">
            SonicBay — Headphones-only retail. This is an automated message, please do not reply.
          </td>
        </tr>
      </table>
    </div>
  `;

  const text = `${greeting}

We received a request to reset the password for your SonicBay account.

Reset your password using this link:
${resetUrl}

This link expires in 15 minutes and can be used once.

If you didn't request a password reset, you can safely ignore this email.

— SonicBay`;

  await transporter.sendMail({
    from: `"${config.fromName}" <${config.user}>`,
    to,
    subject: 'Reset your SonicBay password',
    text,
    html,
  });
}

export async function sendPasswordChangedEmail({ to, name }) {
  const { transporter, config } = getTransporter();
  const safeName = escapeHtml(name || 'there');
  const greeting = name ? `Hi ${name},` : 'Hi there,';

  const html = `
    <div style="margin:0;padding:24px;background:#f5f3ff;font-family:Inter,Arial,Helvetica,sans-serif;color:#1b192e;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2dff5;border-radius:8px;overflow:hidden;">
        <tr>
          <td style="background:#131126;padding:20px 28px;">
            <span style="font-size:20px;font-weight:700;color:#ffffff;letter-spacing:-0.2px;">SonicBay</span>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;">
            <h1 style="margin:0 0 12px;font-size:22px;line-height:30px;font-weight:700;color:#1b192e;">Your password was changed</h1>
            <p style="margin:0 0 12px;font-size:14px;line-height:22px;color:#464555;">${safeName}, the password for your SonicBay account was updated successfully.</p>
            <p style="margin:0;font-size:13px;line-height:20px;color:#464555;">If you did not make this change, reset your password again right away and contact SonicBay support.</p>
          </td>
        </tr>
      </table>
    </div>
  `;

  const text = `${greeting}

The password for your SonicBay account was updated successfully.

If you did not make this change, reset your password again right away and contact SonicBay support.

— SonicBay`;

  await transporter.sendMail({
    from: `"${config.fromName}" <${config.user}>`,
    to,
    subject: 'Your SonicBay password was changed',
    text,
    html,
  });
}

export function isEmailConfigured() {
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').replace(/\s+/g, '');
  const clientUrl = String(process.env.CLIENT_URL || '').trim();
  return Boolean(user && pass && clientUrl);
}

export async function sendAccountApprovedEmail({ to, name, role = 'customer' }) {
  const { transporter, config } = getTransporter();
  const safeName = escapeHtml(name || 'there');
  const isAdmin = role === 'admin';
  const loginUrl = `${config.clientUrl}${isAdmin ? '/admin/login' : '/login'}`;
  const subject = isAdmin
    ? 'Your SonicBay admin account is approved'
    : 'Your SonicBay account is approved';
  const heading = isAdmin
    ? 'Your SonicBay admin account is approved'
    : 'Your SonicBay account is approved';
  const bodyCopy = isAdmin
    ? 'an existing SonicBay admin approved your admin account request.'
    : 'an admin approved your SonicBay account request. You can now sign in.';
  const cta = isAdmin ? 'Sign in to Admin Console' : 'Sign in to SonicBay';

  const html = `
    <div style="margin:0;padding:24px;background:#f5f3ff;font-family:Inter,Arial,Helvetica,sans-serif;color:#1b192e;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2dff5;border-radius:8px;overflow:hidden;">
        <tr>
          <td style="background:#131126;padding:20px 28px;">
            <span style="font-size:20px;font-weight:700;color:#ffffff;">SonicBay</span>
            <span style="display:block;margin-top:4px;font-size:12px;letter-spacing:0.4px;color:#2dd4bf;text-transform:uppercase;">${isAdmin ? 'Admin Console' : 'Headphones-only retail'}</span>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;">
            <h1 style="margin:0 0 12px;font-size:22px;line-height:30px;font-weight:700;color:#1b192e;">${heading}</h1>
            <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#464555;">${safeName}, ${bodyCopy}</p>
            <p style="margin:0 0 22px;"><a href="${escapeHtml(loginUrl)}" style="display:inline-block;padding:12px 24px;background:#2dd4bf;color:#0f0e1a;font-size:15px;font-weight:700;text-decoration:none;border-radius:4px;">${cta}</a></p>
            <p style="margin:0;font-size:13px;line-height:20px;color:#464555;">If you did not create this account, ignore this email.</p>
          </td>
        </tr>
      </table>
    </div>
  `;

  const text = `Hi ${name || 'there'},\n\n${heading}. ${bodyCopy.charAt(0).toUpperCase() + bodyCopy.slice(1)}\n\nSign in here: ${loginUrl}\n\n— SonicBay`;
  await transporter.sendMail({
    from: `"${config.fromName}" <${config.user}>`,
    to,
    subject,
    text,
    html,
  });
}

export async function sendAccountDeniedEmail({ to, name, reason, role = 'customer' }) {
  const { transporter, config } = getTransporter();
  const safeName = escapeHtml(name || 'there');
  const safeReason = reason ? escapeHtml(reason) : '';
  const reasonLine = safeReason
    ? `<p style="margin:0 0 16px;font-size:13px;line-height:20px;color:#464555;"><strong>Reason:</strong> ${safeReason}</p>`
    : '';
  const isAdmin = role === 'admin';
  const heading = isAdmin
    ? 'Your SonicBay admin account request was denied'
    : 'Your SonicBay account request was denied';
  const subject = isAdmin
    ? 'Your SonicBay admin account request was denied'
    : 'Your SonicBay account request was denied';
  const copy = isAdmin
    ? 'your SonicBay admin account request was denied by an admin.'
    : 'your SonicBay account request was denied by an admin.';

  const html = `
    <div style="margin:0;padding:24px;background:#f5f3ff;font-family:Inter,Arial,Helvetica,sans-serif;color:#1b192e;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2dff5;border-radius:8px;overflow:hidden;">
        <tr>
          <td style="background:#131126;padding:20px 28px;">
            <span style="font-size:20px;font-weight:700;color:#ffffff;">SonicBay</span>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;">
            <h1 style="margin:0 0 12px;font-size:22px;line-height:30px;font-weight:700;color:#1b192e;">${heading}</h1>
            <p style="margin:0 0 12px;font-size:14px;line-height:22px;color:#464555;">${safeName}, ${copy}</p>
            ${reasonLine}
            <p style="margin:0;font-size:13px;line-height:20px;color:#464555;">You can reply to the SonicBay team if you think this was a mistake.</p>
          </td>
        </tr>
      </table>
    </div>
  `;

  const text = `Hi ${name || 'there'},\n\n${heading}.${reason ? `\n\nReason: ${reason}` : ''}\n\n— SonicBay`;
  await transporter.sendMail({
    from: `"${config.fromName}" <${config.user}>`,
    to,
    subject,
    text,
    html,
  });
}

export async function sendAccountRoleUpdatedEmail({ to, name, role = 'customer' }) {
  const { transporter, config } = getTransporter();
  const safeName = escapeHtml(name || 'there');
  const isAdmin = role === 'admin';
  const loginUrl = `${config.clientUrl}${isAdmin ? '/admin/login' : '/login'}`;
  const roleLabel = isAdmin ? 'Admin' : 'Customer';
  const subject = isAdmin
    ? 'Your SonicBay role was updated to Admin'
    : 'Your SonicBay role was updated to Customer';
  const cta = isAdmin ? 'Sign in to Admin Portal' : 'Sign in to SonicBay';
  const summary = isAdmin
    ? 'Your SonicBay account now has Admin access. You can sign in to the Admin Portal with your existing password.'
    : 'Your SonicBay account now has standard Customer access. Admin Portal access is no longer available.';

  const html = `
    <div style="margin:0;padding:24px;background:#f5f3ff;font-family:Inter,Arial,Helvetica,sans-serif;color:#1b192e;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2dff5;border-radius:8px;overflow:hidden;">
        <tr>
          <td style="background:#131126;padding:20px 28px;">
            <span style="font-size:20px;font-weight:700;color:#ffffff;">SonicBay</span>
            <span style="display:block;margin-top:4px;font-size:12px;letter-spacing:0.4px;color:#2dd4bf;text-transform:uppercase;">${isAdmin ? 'Admin Portal' : 'Headphones-only retail'}</span>
          </td>
        </tr>
        <tr>
          <td style="padding:28px;">
            <h1 style="margin:0 0 12px;font-size:22px;line-height:30px;font-weight:700;color:#1b192e;">Your SonicBay role was updated to ${roleLabel}</h1>
            <p style="margin:0 0 20px;font-size:14px;line-height:22px;color:#464555;">${safeName}, ${escapeHtml(summary)}</p>
            <p style="margin:0 0 22px;"><a href="${escapeHtml(loginUrl)}" style="display:inline-block;padding:12px 24px;background:#2dd4bf;color:#0f0e1a;font-size:15px;font-weight:700;text-decoration:none;border-radius:4px;">${cta}</a></p>
            <p style="margin:0;font-size:13px;line-height:20px;color:#464555;">If you were not expecting this change, contact the SonicBay team.</p>
          </td>
        </tr>
      </table>
    </div>
  `;

  const text = `Hi ${name || 'there'},\n\n${summary}\n\nSign in here: ${loginUrl}\n\n— SonicBay`;
  await transporter.sendMail({
    from: `"${config.fromName}" <${config.user}>`,
    to,
    subject,
    text,
    html,
  });
}

export default {
  sendPasswordResetLinkEmail,
  sendPasswordChangedEmail,
  sendAccountApprovedEmail,
  sendAccountDeniedEmail,
  sendAccountRoleUpdatedEmail,
  isEmailConfigured,
};
