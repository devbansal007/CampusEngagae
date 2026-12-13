import { Resend } from 'resend';
import { env } from '../config/env';

export interface EmailSendResult {
  sent: boolean;
  configured: boolean;
  message: string;
}

function renderEmailShell(title: string, preheader: string, bodyHtml: string): string {
  return `
  <!doctype html>
  <html>
    <body style="margin:0;padding:0;background-color:#080B16;color:#FFFFFF;font-family:'Plus Jakarta Sans','Manrope',Arial,sans-serif;">
      <div style="display:none;max-height:0;overflow:hidden;">${preheader}</div>
      <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#080B16;padding:32px 16px;">
        <tr>
          <td align="center">
            <table width="100%" style="max-width:560px;background-color:#101626;border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:32px;">
              <tr>
                <td style="padding-bottom:20px;border-bottom:1px solid rgba(255,255,255,0.09);">
                  <span style="font-size:18px;font-weight:700;color:#FFFFFF;letter-spacing:-0.02em;">CampusConnect</span>
                </td>
              </tr>
              <tr>
                <td style="padding-top:24px;">
                  <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#FFFFFF;">${title}</h1>
                  <div style="font-size:15px;line-height:1.6;color:#A5ADC0;">${bodyHtml}</div>
                </td>
              </tr>
              <tr>
                <td style="padding-top:28px;border-top:1px solid rgba(255,255,255,0.09);font-size:12px;color:#A5ADC0;">
                  Your Campus. Your Events. Your Experience.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendViaResend(to: string, subject: string, html: string): Promise<EmailSendResult> {
  if (!env.resend.apiKey) {
    return {
      sent: false,
      configured: false,
      message: 'Resend API key is not configured (set RESEND_API_KEY in environment to deliver emails).',
    };
  }
  try {
    const resend = new Resend(env.resend.apiKey);
    const { error } = await resend.emails.send({
      from: env.resend.fromEmail,
      to,
      subject,
      html,
    });
    if (error) {
      return { sent: false, configured: true, message: error.message };
    }
    return { sent: true, configured: true, message: 'Email delivered via Resend.' };
  } catch (err) {
    return { sent: false, configured: true, message: (err as Error).message };
  }
}

export async function sendRegistrationConfirmationEmail(params: {
  to: string;
  studentName: string;
  eventTitle: string;
  eventDate: string;
  startTime: string;
  venue: string;
}): Promise<EmailSendResult> {
  const html = renderEmailShell(
    'Registration Confirmed',
    `Your seat for ${escapeHtml(params.eventTitle)} is confirmed.`,
    `<p>Hi ${escapeHtml(params.studentName)},</p>
     <p>Your registration for <strong style="color:#FFFFFF;">${escapeHtml(params.eventTitle)}</strong> is confirmed.</p>
     <p style="background:#151A2B;padding:14px 16px;border-radius:8px;border:1px solid rgba(255,255,255,0.09);color:#FFFFFF;">
       <strong>Date:</strong> ${escapeHtml(params.eventDate)} at ${escapeHtml(params.startTime)}<br/>
       <strong>Venue:</strong> ${escapeHtml(params.venue)}
     </p>
     <p>You can manage your passes or export to Google Calendar anytime from your Student Dashboard.</p>`
  );
  return sendViaResend(params.to, `Confirmed: ${params.eventTitle} — CampusConnect`, html);
}

export async function sendPasswordResetEmail(params: {
  to: string;
  studentName: string;
  resetUrl: string;
}): Promise<EmailSendResult> {
  const html = renderEmailShell(
    'Reset Your Password',
    'Reset your CampusConnect account password.',
    `<p>Hi ${escapeHtml(params.studentName)},</p>
     <p>We received a request to reset your CampusConnect password. Use the link below within 30 minutes:</p>
     <p style="margin:24px 0;">
       <a href="${escapeHtml(params.resetUrl)}" style="display:inline-block;background:#815BFF;color:#FFFFFF;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;">Reset Password</a>
     </p>
     <p>If you did not request this change, you can safely ignore this message.</p>`
  );
  return sendViaResend(params.to, 'Password Reset — CampusConnect', html);
}

export async function sendAnnouncementNotificationEmail(params: {
  recipients: string[];
  title: string;
  message: string;
}): Promise<EmailSendResult> {
  if (!env.resend.apiKey) {
    return {
      sent: false,
      configured: false,
      message: 'Announcement saved in CampusConnect. Email broadcast skipped (RESEND_API_KEY not set).',
    };
  }
  if (params.recipients.length === 0) {
    return { sent: false, configured: true, message: 'No student recipients registered yet.' };
  }
  const html = renderEmailShell(
    escapeHtml(params.title),
    escapeHtml(params.title),
    `<p>${escapeHtml(params.message)}</p>`
  );
  // Send to first batch safely
  return sendViaResend(params.recipients[0], `Campus Announcement: ${params.title}`, html);
}
