/**
 * emailTemplates.ts — Shared email layout, components, and template functions.
 *
 * Provider:
 *   - Development: nodemailer via local MailDev SMTP (localhost:1025) or console
 *   - Production:  Cloudflare Email Service (sole transactional email provider)
 *
 * Configure via environment variables:
 *   EMAIL_PROVIDER  — cloudflare (default) or console
 *   CLOUDFLARE_EMAIL_ACCOUNT_ID / CLOUDFLARE_EMAIL_API_TOKEN — Cloudflare sender credentials
 *   EMAIL_FROM      — sender address (default: noreply@notifications.makechurcheazy.com)
 */

import nodemailer from "nodemailer";
import { renderEmailHtml } from "./emailBranding";
import { resolveTransactionalSender, sendTransactionalEmail } from "./emailProvider";
import { logEmailEvent } from "./emailLog";
import type { OfferHero } from "./offerLadderLogic";

// ─── Config ─────────────────────────────────────────────────────────────────

const DEFAULT_EMAIL_FROM = "noreply@notifications.makechurcheazy.com";
const APPROVED_EMAIL_SENDER_DOMAIN = "notifications.makechurcheazy.com";
const EMAIL_FROM_NAME = process.env.EMAIL_FROM_NAME || "MakeChurchEazy";
const EMAIL_FROM = resolveEmailFrom(process.env.EMAIL_FROM);
const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL || "https://makechurcheazy.com";
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || "support@makechurcheazy.com";
const COMMUNITY_URL = "https://chat.whatsapp.com/EQIuXfpCTBOG7YOSf2nKqU?mode=gi_t";

function extractEmailAddress(value: string): string {
  const bracketMatch = value.match(/<([^>]+)>/);
  return (bracketMatch?.[1] || value).trim().replace(/^["']|["']$/g, "");
}

function resolveEmailFrom(value: string | undefined): string {
  const raw = (value || DEFAULT_EMAIL_FROM).trim();
  const email = extractEmailAddress(raw);
  const domain = email.split("@")[1]?.toLowerCase() || "";

  if (domain !== APPROVED_EMAIL_SENDER_DOMAIN) {
    if (value) {
      console.warn(`[email] Ignoring unverified sender domain "${domain}". Using ${DEFAULT_EMAIL_FROM}.`);
    }
    return DEFAULT_EMAIL_FROM;
  }

  return email;
}

function formatEmailFrom(): string {
  return `${EMAIL_FROM_NAME} <${EMAIL_FROM}>`;
}

// ─── Dev SMTP Transport (MailDev) ───────────────────────────────────────────

let _devTransporter: nodemailer.Transporter | null = null;

function getDevTransporter(): nodemailer.Transporter {
  if (!_devTransporter) {
    _devTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "localhost",
      port: parseInt(process.env.SMTP_PORT || "1025", 10),
      secure: false,
      tls: { rejectUnauthorized: false },
    });
    console.log("[email] Dev SMTP transport created → MailDev at localhost:1025");
  }
  return _devTransporter;
}

// ─── Send Utility ───────────────────────────────────────────────────────────

export interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  /** Extra mail headers (List-Unsubscribe for marketing). */
  headers?: Record<string, string>;
  /** Saved with the email log entry, e.g. which campaign it belongs to. */
  metadata?: Record<string, unknown>;
  /** Called with the provider's error when delivery fails. */
  onFailure?: (error: string) => void;
}

export async function sendEmail(options: SendEmailOptions): Promise<boolean> {
  const { to, subject, html } = options;
  const renderedHtml = await renderEmailHtml(html, { recipient: to });
  console.log(`[email] To: ${to} | Subject: ${subject}`);

  // ── Development: route through MailDev SMTP or real provider if requested ──
  const useRealInDev = process.env.EMAIL_DEV_SEND_REAL === "true";
  if (process.env.NODE_ENV === "development" && !useRealInDev) {
    try {
      const transporter = getDevTransporter();
      const info = await transporter.sendMail({
        from: formatEmailFrom(),
        to,
        subject,
        html: renderedHtml,
      });
      console.log(`[email] Dev SMTP sent → ${info.messageId}`);
      console.log(`[email] Preview: http://localhost:1080/#/email/${info.messageId}`);
      logEmailEvent({
        to,
        subject,
        html: renderedHtml,
        status: "sent",
        provider: "maildev-smtp",
      }).catch(() => {});
      return true;
    } catch (err) {
      const codeMatch =
        renderedHtml.match(/font-family:\s*monospace[^>]*>(\d{4,8})<\/span>/i) ||
        renderedHtml.match(/>(\d{6})<\/span>/) ||
        subject.match(/\b\d{6}\b/);
      if (codeMatch) {
        console.log(`\n======================================================`);
        console.log(`🔑 DEV AUTH CODE for ${to}: [ ${codeMatch[1] || codeMatch[0]} ]`);
        console.log(`   Subject: ${subject}`);
        console.log(`======================================================\n`);
      } else {
        console.log(`[email] DEV EMAIL for ${to}: ${subject}`);
      }
      logEmailEvent({
        to,
        subject,
        html: renderedHtml,
        status: "sent",
        provider: "console-dev",
      }).catch(() => {});
      return true;
    }
  }

  // ── Production / Real Provider: selected provider ──
  const result = await sendTransactionalEmail({
    from: resolveTransactionalSender({ email: EMAIL_FROM, name: EMAIL_FROM_NAME }),
    to: [to],
    subject,
    html: renderedHtml,
    category: "transactional",
    ...(options.headers ? { headers: options.headers } : {}),
  });

  if (!result.sent) {
    console.error(`[email] Delivery failed for ${to} via ${result.provider}:`, result.error);
    options.onFailure?.(result.error || "");
    logEmailEvent({
      to,
      subject,
      html: renderedHtml,
      metadata: options.metadata,
      status: "failed",
      provider: result.provider || "transactional",
      error: result.error || "Provider failed to send email",
    }).catch(() => {});
    return false;
  }

  console.log(`[email] ${result.provider} sent successfully to: ${to}`);
  logEmailEvent({
    to,
    subject,
    html: renderedHtml,
    metadata: options.metadata,
    status: "sent",
    provider: result.provider || "transactional",
  }).catch(() => {});
  return true;
}

// ─── Layout & Components ────────────────────────────────────────────────────
//
// Email design system (follows docs/DESIGN.md):
//   • Light content panel (#F8FAFC) with the brand mark + wordmark top-left,
//     plain-language greeting and prose, and a "— The MakeChurchEazy Team" sign-off.
//   • Dark footer band (#0F172A) with the white mark, social icons, a hairline
//     divider, footer text and "This email was sent to …".
//   • Inter type, slate neutrals, Primary Blue for links/buttons, orange used sparingly.

const FONT =
  "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const C = {
  offerGold: "#FDE047",
  page: "#FFFFFF",
  panel: "#F8FAFC",
  surface: "#FFFFFF",
  border: "#E2E8F0",
  text: "#0F172A",
  body: "#334155",
  muted: "#64748B",
  footerBg: "#0F172A",
  footerRule: "#334155",
  footerText: "#94A3B8",
} as const;

const EMAIL_ASSET_BASE = `${APP_URL.replace(/\/+$/, "")}/email`;

function socialIcon(urlVar: string, icon: string, label: string): string {
  return `{{#if social.${urlVar}}}<td style="padding:0 18px 0 0;"><a href="{{social.${urlVar}}}" target="_blank" style="display:inline-block;text-decoration:none;"><img src="${EMAIL_ASSET_BASE}/social-${icon}.png" width="22" height="22" alt="${label}" style="display:block;width:22px;height:22px;border:0;outline:none;"></a></td>{{/if}}`;
}

function wordmark(markVar: string, color: string, size: number): string {
  const markH = Math.round(size * 1.15);
  const markW = Math.round((markH * 77) / 96);
  return `
    <a href="{{brand.websiteUrl}}" target="_blank" style="text-decoration:none;display:inline-block;">
      <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        <tr>
          <td style="vertical-align:middle;padding:0 10px 0 0;">
            <img src="{{brand.${markVar}}}" width="${markW}" height="${markH}" alt="" style="display:block;width:${markW}px;height:${markH}px;border:0;outline:none;">
          </td>
          <td style="vertical-align:middle;font-family:${FONT};font-size:${size}px;font-weight:700;letter-spacing:-0.02em;color:${color};line-height:1;">{{brand.appName}}</td>
        </tr>
      </table>
    </a>`;
}

function welcomeBanner(): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:{{brand.primaryColor}};color:${C.surface};">
    <tr><td align="center" style="padding:24px 12px 0;">${wordmark("markLightUrl", C.surface, 19)}</td></tr>
    <tr><td align="center" style="padding:18px 12px 16px;">
      <h1 style="margin:0;font-family:${FONT};font-weight:800;font-size:36px;line-height:1.08;letter-spacing:-0.04em;">Welcome to <span style="color:${C.offerGold};white-space:nowrap;">the family.</span></h1>
    </td></tr>
    <tr><td style="font-size:0;line-height:0;"><img src="${EMAIL_ASSET_BASE}/welcome-ink.png" alt="" width="600" style="width:100%;max-width:600px;height:auto;display:block;border:0;"></td></tr>
  </table>`;
}

function churchBanner(first: string, second: string): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;background:{{brand.primaryColor}};color:${C.surface};">
    <tr><td colspan="2" class="mce-pad" style="padding:26px 40px 0;">${wordmark("markLightUrl", C.surface, 20)}</td></tr>
    <tr><td class="mce-title" style="padding:24px 0 32px 40px;font:800 38px/1.08 ${FONT};letter-spacing:-0.035em;">${escapeEmailText(first)}<br><span style="color:${C.offerGold};">${escapeEmailText(second)}</span></td>
    <td width="41%" style="padding:12px 14px 20px 0;"><img width="220" alt="" src="${EMAIL_ASSET_BASE}/timi-trial-low-cut.png" style="display:block;width:100%;max-width:220px;height:auto;"></td></tr></table>`;
}

function wrap(title: string, body: string, hero?: string, options?: { preheader: string; unsubscribeUrl: string; styles: string }): string {
  return `
    <!doctype html>
    <html lang="en" xmlns="http://www.w3.org/1999/xhtml">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="x-apple-disable-message-reformatting">
        <meta name="color-scheme" content="light">
        <meta name="supported-color-schemes" content="light">
        <title>${title}</title>
        <style>
          ${options?.styles ?? ""}
          .mce-btn a:hover {text-decoration:underline !important;}
          .mce-btn a:focus-visible {outline:2px solid ${C.text};outline-offset:3px;}
          @media only screen and (max-width:620px) {
            .mce-title {padding-left:24px !important;font-size:26px !important;}
            .mce-btn {width:100% !important;}
            .mce-pad { padding-left:24px !important; padding-right:24px !important; }
            .mce-btn a { display:block !important; text-align:center !important; }
          }
        </style>
      </head>
      <body style="margin:0;padding:0;background:${C.page};font-family:${FONT};-webkit-font-smoothing:antialiased;">
        <div style="display:none;max-height:0;overflow:hidden;color:transparent;opacity:0;">
          ${options ? escapeEmailText(options.preheader) : `{{brand.appName}} - ${title}`}
        </div>

        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};border-collapse:collapse;">
          <tr>
            <td${options ? ' class="offer-shell"' : ""} align="center" style="padding:24px 0;">
              <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;border-collapse:collapse;">

                <tr><td>${hero || `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td class="mce-pad" style="padding:24px 40px;background:{{brand.primaryColor}};">${wordmark("markLightUrl", C.surface, 21)}</td></tr></table>`}</td></tr>
                <!-- Content panel -->
                <tr>
                  <td class="mce-pad" style="background:${C.panel};padding:${options ? "26px 40px" : "30px 40px 32px"};">
                    <div style="font-family:${FONT};font-size:16px;line-height:1.75;color:${C.body};">
                      ${body}
                      <p style="margin:${options ? "8px" : "28px"} 0 0;font-size:${options ? 14 : 16}px;line-height:1.75;color:${C.text};">&mdash; The {{brand.appName}} Team</p>
                    </div>
                  </td>
                </tr>

                <!-- Footer band -->
                ${options ? offerFooter(options.unsubscribeUrl) : `
                <tr>
                  <td class="mce-pad" style="background:${C.footerBg};padding:22px 40px;">
                    <p style="margin:0;font-size:14px;color:${C.surface};font-weight:700;">{{brand.appName}}</p>
                    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:12px 0 0;">
                      <tr>
                        ${socialIcon("youtubeUrl", "youtube", "YouTube")}
                        ${socialIcon("whatsappUrl", "whatsapp", "WhatsApp")}
                        ${socialIcon("facebookUrl", "facebook", "Facebook")}
                        ${socialIcon("instagramUrl", "instagram", "Instagram")}
                        ${socialIcon("twitterUrl", "x", "X")}
                        ${socialIcon("linkedinUrl", "linkedin", "LinkedIn")}
                        ${socialIcon("tiktokUrl", "tiktok", "TikTok")}
                      </tr>
                    </table>
                    <div style="border-top:1px solid ${C.footerRule};margin:16px 0;height:0;line-height:0;font-size:0;">&nbsp;</div>
                    <p style="margin:0 0 12px;font-family:${FONT};font-size:12px;line-height:1.7;color:${C.footerText};">{{brand.footerText}}</p>
                    <p style="margin:0 0 12px;font-family:${FONT};font-size:12px;line-height:1.7;color:${C.footerText};">
                      <a href="mailto:{{brand.supportEmail}}" style="color:${C.footerText};text-decoration:underline;">{{brand.supportEmail}}</a>
                      &nbsp;&middot;&nbsp;
                      <a href="{{brand.preferencesUrl}}" target="_blank" style="color:${C.footerText};text-decoration:underline;">Email preferences</a>
                      &nbsp;&middot;&nbsp;
                      <a href="{{brand.websiteUrl}}" target="_blank" style="color:${C.footerText};text-decoration:underline;">Website</a>
                    </p>
                    {{#if recipient}}<p style="margin:0 0 12px;font-family:${FONT};font-size:12px;line-height:1.7;color:${C.footerText};">This email was sent to <span style="color:${C.footerText};text-decoration:none;">{{recipient}}</span>.</p>{{/if}}
                    <p style="margin:0;font-family:${FONT};font-size:12px;line-height:1.7;color:${C.footerText};">&copy; {{year}} {{brand.appName}}. All rights reserved.</p>
                  </td>
                </tr>`}

              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `.trim();
}

function heading(text: string): string {
  return `<h1 style="margin:0 0 16px;font-family:${FONT};font-size:26px;font-weight:700;color:${C.text};line-height:1.3;letter-spacing:-0.01em;">${text}</h1>`;
}

// Older templates pass the pre-redesign light grey (#94a3b8) for secondary copy.
// It fails contrast on the light panel, so map it to the design-system muted text.
const LEGACY_MUTED = new Set(["#94a3b8", "#94A3B8"]);

function paragraph(text: string, opts?: { color?: string; mt?: number }): string {
  const requested = opts?.color;
  const color = !requested ? C.body : LEGACY_MUTED.has(requested) ? C.muted : requested;
  const size = color === C.muted ? 14 : 16;
  const mt = opts?.mt ?? 0;
  return `<p style="margin:${mt}px 0 16px;font-family:${FONT};font-size:${size}px;color:${color};line-height:1.75;">${text}</p>`;
}

function escapeEmailText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function button(href: string, label: string): string {
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" class="mce-btn" style="border-collapse:collapse;margin:8px 0 24px;">
      <tr>
        <td style="border-radius:4px;background:{{brand.primaryColor}};">
          <a href="${href}" target="_blank" style="display:inline-block;padding:13px 24px;font-family:${FONT};font-size:15px;font-weight:600;line-height:1;color:#FFFFFF;text-decoration:none;border-radius:4px;">${label}</a>
        </td>
      </tr>
    </table>
  `;
}

function card(rows: [label: string, value: string][]): string {
  const cells = rows
    .map(
      ([label, value], i) => `
        <tr>
          <td style="padding:${i === 0 ? 0 : 12}px 0 0;">
            <p style="margin:0;font-family:${FONT};font-size:12px;font-weight:500;color:${C.muted};text-transform:uppercase;letter-spacing:0.06em;">${label}</p>
            <p style="margin:3px 0 0;font-family:${FONT};font-size:15px;color:${C.text};font-weight:600;">${value}</p>
          </td>
        </tr>`
    )
    .join("");

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:8px 0 24px;">
      <tr>
        <td style="background:${C.surface};border:1px solid ${C.border};border-left:3px solid {{brand.primaryColor}};border-radius:4px;padding:18px 20px;overflow-wrap:anywhere;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
            ${cells}
          </table>
        </td>
      </tr>
    </table>
  `;
}

/** One-time code block (login / verification). */
function codeBlock(code: string): string {
  return `
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:8px 0 24px;">
      <tr>
        <td align="center" style="background:${C.text};border-radius:4px;padding:18px 22px;">
          <span style="font-size:30px;font-weight:700;color:${C.offerGold};letter-spacing:0.16em;font-family:monospace;">${escapeEmailText(code)}</span>
        </td>
      </tr>
    </table>
  `;
}

function divider(): string {
  return `<div style="border-top:1px solid ${C.border};margin:28px 0;height:0;line-height:0;font-size:0;">&nbsp;</div>`;
}

/** Footer line for marketing email: one click to stop offers and promotional email. */
function unsubscribeFooter(url: string): string {
  return `<p style="margin:26px 0 0;font-size:12px;color:${C.body};line-height:1.6;">Don't want offers like this? <a href="${url}" style="color:#64748b;text-decoration:underline;">Unsubscribe</a>. Account, security and billing emails will still reach you.</p>`;
}

// ─── Auth Email Templates ───────────────────────────────────────────────────

export function loginCodeEmail(code: string, expiresIn = "one minute"): SendEmailOptions {
  return {
    to: "", // set by caller
    subject: "Your MakeChurchEazy sign-in code",
    html: wrap(
      "Login verification",
      `
        ${heading("Your sign-in code")}
        ${paragraph(`Use this code to sign in to MakeChurchEazy. It expires in ${expiresIn}. Please keep it private.`)}
        ${codeBlock(code)}
        ${paragraph("If you didn't request this, you can ignore this email.", { color: "#94a3b8", mt: 8 })}
      `
    ),
  };
}

export function verificationEmail(actionUrl: string): SendEmailOptions {
  return {
    to: "",
    subject: "Verify your email address — MakeChurchEazy",
    html: wrap(
      "Email verification",
      `
        ${heading("Verify your email")}
        ${paragraph("Please confirm this is your email address so you can finish setting up MakeChurchEazy.")}
        ${button(actionUrl, "Verify email address")}
        ${paragraph("If you didn't create an account, you can ignore this email.", { color: "#94a3b8" })}
      `
    ),
  };
}

export function verificationCodeEmail(code: string): SendEmailOptions {
  return {
    to: "",
    subject: "Confirm your MakeChurchEazy email",
    html: wrap(
      "Email verification",
      `
        ${heading("Verify your email")}
        ${paragraph("Enter this code in MakeChurchEazy to confirm your email address. It expires in 10 minutes.")}
        ${codeBlock(code)}
        ${paragraph("If you didn't create an account, you can ignore this email.", { color: "#94a3b8", mt: 8 })}
      `
    ),
  };
}

/** The welcome subject/message an admin set in Settings → Notifications. */
export interface WelcomeEmailOverrides {
  welcomeEmailSubject?: string;
  welcomeEmailMessage?: string;
}

/** The admin's welcome message as email paragraphs, or null to keep the built-in intro. */
function customWelcomeIntro(userName: string, custom?: WelcomeEmailOverrides): string | null {
  const message = custom?.welcomeEmailMessage?.trim();
  if (!message) return null;
  return message
    .replace(/\{\{\s*name\s*\}\}/gi, userName || "there")
    .split(/\n{2,}/)
    .map((block) => escapeEmailText(block.trim()).replace(/\n/g, "<br />"))
    .filter(Boolean)
    .map((block) => paragraph(block))
    .join("");
}

function customWelcomeSubject(fallback: string, custom?: WelcomeEmailOverrides): string {
  return custom?.welcomeEmailSubject?.trim() || fallback;
}

/** A numbered list of short steps, styled like the other email paragraphs. */
function steps(items: string[]): string {
  const li = items
    .map((item) => `<li style="margin:0 0 8px;font-family:${FONT};font-size:16px;color:${C.body};line-height:1.7;">${item}</li>`)
    .join("");
  return `<ol style="margin:0 0 16px;padding-left:22px;">${li}</ol>`;
}

/** The reassurance we repeat in the setup emails: MakeChurchEazy sets up OBS or vMix itself. */
function setupNote(): string {
  return paragraph(
    `<strong>Good to know:</strong> you do not need to build anything in OBS or vMix. {{brand.appName}} adds what it needs and keeps it updated for you.`,
  );
}

/** "11 days left in your trial.", or nothing once the trial is over. */
function trialLeftLine(trialEndsAt: string): string {
  const ms = new Date(trialEndsAt).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const days = Math.ceil(ms / 86_400_000);
  return paragraph(`${days} day${days === 1 ? "" : "s"} left in your trial.`, { color: C.muted });
}

export function welcomeEmail(params: {
  userName: string;
  userEmail: string;
  /** Left out for an account that has no trial yet; the trial line is then not shown. */
  trialDays?: number;
  trialEndsAt?: string;
  custom?: WelcomeEmailOverrides;
}): SendEmailOptions {
  const { userName, userEmail, trialDays, trialEndsAt, custom } = params;
  const endDate = trialEndsAt
    ? new Date(trialEndsAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })
    : "";
  const trialLine = trialDays && endDate
    ? paragraph(`Your ${trialDays}-day trial runs until ${endDate}.`, { color: C.muted })
    : "";

  return {
    to: userEmail,
    subject: customWelcomeSubject("Your first verse on screen in 5 minutes", custom),
    html: wrap(
      "You’re in.",
      `
        ${customWelcomeIntro(userName, custom) ?? paragraph(`Hi ${escapeEmailText(userName)}, welcome to {{brand.appName}}. Let’s get one Bible verse on your screen today. That’s the whole job.`)}
        ${setupNote()}
        ${paragraph(`<strong>Do this:</strong>`)}
        ${steps([
          "Open OBS or vMix, then open the {{brand.appName}} dock. Wait for it to say <strong>Connected</strong>.",
          "Click the <strong>Bible</strong> tab and type <strong>psalm 23</strong>.",
          "Click any verse. It goes live on your screen straight away.",
        ])}
        ${button(`${APP_URL}/dashboard`, "Put a verse on screen")}
        ${paragraph(`Once that works, you have done the hard part. Lyrics and sermon notes follow the same pattern, and we will show you each one in the next few days.`)}
        {{#if social.youtubeUrl}}${paragraph(`Want to see it done first? Watch our short tutorials on <a href="{{social.youtubeUrl}}" target="_blank" style="color:{{brand.primaryColor}};">our YouTube channel</a>.`)}{{/if}}
        ${paragraph(`Stuck on a step? Just reply to this email with one line and a real person will help you.`)}
        ${paragraph(`<strong>P.S.</strong> Tell us what your church uses the app for most: lyrics, Bible or live stream. We will send you the right tips first.`)}
        ${trialLine}
      `,
      welcomeBanner(),
    ),
  };
}

export function passwordResetEmail(actionUrl: string): SendEmailOptions {
  return {
    to: "",
    subject: "Reset your password — MakeChurchEazy",
    html: wrap(
      "Password reset",
      `
        ${heading("Reset your password")}
        ${paragraph("Someone asked to reset your MakeChurchEazy password. If that was you, choose a new password below.")}
        ${button(actionUrl, "Choose a new password")}
        ${paragraph("If you didn't request a password reset, you can ignore this email. Your password will remain unchanged.", { color: "#94a3b8" })}
      `
    ),
  };
}

export function migrationEmail(actionUrl: string): SendEmailOptions {
  return {
    to: "",
    subject: "Set your password — MakeChurchEazy",
    html: wrap(
      "Set your password",
      `
        ${heading("Set your password")}
        ${paragraph("You used Google to sign in before. Please set a password so you can continue using the same MakeChurchEazy account.")}
        ${button(actionUrl, "Set my password")}
        ${paragraph("If you didn't request this, you can ignore this email.", { color: "#94a3b8" })}
      `
    ),
  };
}

export function passwordChangedEmail(params: {
  userName: string;
  userEmail: string;
  changedBy?: "migration" | "reset" | "manual";
}): SendEmailOptions {
  const { userName, userEmail, changedBy } = params;
  const contextMap = {
    migration: "Your password has been set after migrating from your previous authentication method.",
    reset: "Your password has been reset successfully.",
    manual: "Your password has been changed.",
  };
  const context = changedBy ? contextMap[changedBy] : "Your password has been changed.";

  return {
    to: userEmail,
    subject: "Your password has been changed — MakeChurchEazy",
    html: wrap(
      "Password changed",
      `
        ${heading("Password changed")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, ${context}`)}
        ${card([["Time", new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })]])}
        ${paragraph("If you did not make this change, please contact our support team immediately so we can secure your account.")}
        ${button(`mailto:${SUPPORT_EMAIL}`, "Contact support")}
        ${paragraph("For your security, we recommend enabling two-factor authentication in your account settings.", { color: "#94a3b8", mt: 16 })}
      `
    ),
  };
}

// ─── Email Change Templates ─────────────────────────────────────────────────

export function emailChangeVerificationEmail(
  newEmail: string,
  token: string
): SendEmailOptions {
  const confirmUrl = `${APP_URL}/settings/email/confirm?token=${token}`;
  return {
    to: newEmail,
    subject: "Verify your new email address — MakeChurchEazy",
    html: wrap(
      "Email change",
      `
        ${heading("Verify your new email")}
        ${paragraph(`You requested to change your MakeChurchEazy account email to <strong style="color:#0f172a;">${newEmail}</strong>.`)}
        ${paragraph("Confirm the new address within 24 hours.")}
        ${button(confirmUrl, "Verify email address")}
        ${paragraph("If you didn't request this change, you can ignore this email. Your current email will remain active.", { color: "#94a3b8" })}
        ${paragraph("For security, you can only change your email once every 30 days.", { color: "#94a3b8", mt: 4 })}
      `
    ),
  };
}

export function emailChangeNotificationEmail(
  oldEmail: string,
  newEmail: string
): SendEmailOptions {
  return {
    to: oldEmail,
    subject: "Your MakeChurchEazy email was changed",
    html: wrap(
      "Email changed",
      `
        ${heading("Email address changed")}
        ${paragraph(`Your MakeChurchEazy account email has been changed from <strong style="color:#0f172a;">${oldEmail}</strong> to <strong style="color:#0f172a;">${newEmail}</strong>.`)}
        ${paragraph(`If you did not make this change, please contact support immediately at <a href="mailto:${SUPPORT_EMAIL}" style="color:{{brand.primaryColor}};">${SUPPORT_EMAIL}</a>.`)}
      `
    ),
  };
}

export function emailChangeConfirmedEmail(
  newEmail: string
): SendEmailOptions {
  return {
    to: newEmail,
    subject: "Your MakeChurchEazy email has been updated",
    html: wrap(
      "Email updated",
      `
        ${heading("Email address verified")}
        ${paragraph(`Your MakeChurchEazy account email is now <strong style="color:#0f172a;">${newEmail}</strong>.`)}
        ${paragraph("We’ll send account updates to this address from now on.")}
        ${paragraph("For security, you can only change your email once every 30 days.", { color: "#94a3b8", mt: 4 })}
      `
    ),
  };
}

// ─── Subscription Email Templates ───────────────────────────────────────────

interface SubscriptionEmailParams {
  userName: string;
  userEmail: string;
  planName: string;
  billingCycle?: string;
  credits?: number;
  expiresAt?: string;
  amountPaid?: string;
}

export function subscriptionActivatedEmail(
  params: SubscriptionEmailParams
): SendEmailOptions {
  const { userName, userEmail, planName, billingCycle, credits, expiresAt, amountPaid } = params;
  const renewDate = expiresAt
    ? new Date(expiresAt).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    })
    : null;

  return {
    to: userEmail,
    subject: `Your ${planName} subscription is active — MakeChurchEazy`,
    html: wrap(
      "Subscription active",
      `
        ${heading(`Welcome to ${planName}!`)}
        ${paragraph(`Hi ${escapeEmailText(userName)}, your <strong style="color:#0f172a;">${planName}</strong> subscription is now active.`)}
        ${card(
        [
          ["Plan", `${planName}${billingCycle ? ` (${billingCycle})` : ""}`],
          ...(credits != null
            ? [["Credits", credits === -1 ? "Unlimited" : String(credits)] as [string, string]]
            : []),
          ...(amountPaid ? [["Amount paid", amountPaid] as [string, string]] : []),
          ...(renewDate ? [["Renews", renewDate] as [string, string]] : []),
        ]
      )}
        ${button(`${APP_URL}/dashboard`, "Open dashboard")}
        ${paragraph(`Open MakeChurchEazy online to see your new plan. Need help? Visit our <a href="${COMMUNITY_URL}" style="color:{{brand.primaryColor}};">community</a>.`, { color: "#94a3b8" })}
      `
    ),
  };
}

export function subscriptionRenewedEmail(
  params: {
    userName: string;
    userEmail: string;
    planName: string;
    expiresAt: string;
    amountPaid?: string;
  }
): SendEmailOptions {
  const { userName, userEmail, planName, expiresAt, amountPaid } = params;
  const renewDate = new Date(expiresAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return {
    to: userEmail,
    subject: `Your ${planName} subscription has renewed — MakeChurchEazy`,
    html: wrap(
      "Subscription renewed",
      `
        ${heading("Subscription renewed")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, your <strong style="color:#0f172a;">${planName}</strong> subscription has renewed. Thank you for staying with us.`)}
        ${card([
        ["Plan", planName],
        ...(amountPaid ? [["Amount charged", amountPaid] as [string, string]] : []),
        ["Next renewal", renewDate],
      ])}
      `
    ),
  };
}

export function adminManagedSubscriptionEmail(params: {
  userName: string;
  userEmail: string;
  planName: string;
  billingCycle: string;
  expiresAt: string;
  mode: "started" | "renewed";
  amountPaid?: string;
  paymentReference?: string;
}): SendEmailOptions {
  const { userName, userEmail, planName, billingCycle, expiresAt, mode, amountPaid, paymentReference } = params;
  const accessUntil = new Date(expiresAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const isRenewal = mode === "renewed";

  return {
    to: userEmail,
    subject: `Your ${planName} subscription has ${isRenewal ? "renewed" : "started"} — MakeChurchEazy`,
    html: wrap(
      isRenewal ? "Subscription renewed" : "Subscription started",
      `
        ${heading(isRenewal ? "Subscription renewed" : "Subscription started")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, your <strong style="color:#0f172a;">${planName}</strong> subscription has been ${isRenewal ? "renewed" : "started"}.`)}
        ${paragraph("Our team has confirmed your payment. You can use your plan right away.")}
        ${card([
        ["Plan", `${planName} (${billingCycle})`],
        ...(amountPaid ? [["Amount paid", amountPaid] as [string, string]] : []),
        ...(paymentReference ? [["Payment reference", paymentReference] as [string, string]] : []),
        ["Access until", accessUntil],
      ])}
        ${button(`${APP_URL}/dashboard`, "Open dashboard")}
        ${paragraph("Your plan will appear the next time you open MakeChurchEazy online.", { color: "#94a3b8" })}
      `
    ),
  };
}

export function subscriptionCancelledEmail(
  params: {
    userName: string;
    userEmail: string;
    planName: string;
    expiresAt: string;
  }
): SendEmailOptions {
  const { userName, userEmail, planName, expiresAt } = params;
  const accessUntil = new Date(expiresAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return {
    to: userEmail,
    subject: `Your ${planName} subscription has been cancelled — MakeChurchEazy`,
    html: wrap(
      "Subscription cancelled",
      `
        ${heading("Subscription cancelled")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, your <strong style="color:#0f172a;">${planName}</strong> subscription has been cancelled.`)}
        ${paragraph(`You'll continue to have access until <strong style="color:#0f172a;">${accessUntil}</strong>. After that, your account will return to the Free plan.`)}
        ${button(`${APP_URL}/dashboard`, "Resubscribe")}
      `
    ),
  };
}

/**
 * Link that opens checkout for the plan the person already has. `renew=1` tells
 * the plans page to start the payment even though the subscription is still active.
 * They sign in first if they are not already.
 */
export function renewCheckoutUrl(plan?: string | null, billingCycle?: string | null): string {
  const p = String(plan || "").toLowerCase();
  const c = String(billingCycle || "").toLowerCase();
  if (!["basic", "growth", "pro"].includes(p)) return `${APP_URL}/subscription/plans`;
  const cycle = c === "yearly" ? "yearly" : "monthly";
  return `${APP_URL}/subscription/plans?checkout=${p}&billingCycle=${cycle}&renew=1`;
}

export function subscriptionExpiredEmail(
  params: {
    userName: string;
    userEmail: string;
    planName: string;
    expiredAt: string;
    plan?: string | null;
    billingCycle?: string | null;
  }
): SendEmailOptions {
  const { userName, userEmail, planName, expiredAt, plan, billingCycle } = params;
  const expiryDate = new Date(expiredAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return {
    to: userEmail,
    subject: `Your ${planName} subscription has expired — MakeChurchEazy`,
    html: wrap(
      "Subscription expired",
      `
        ${heading("Your subscription has expired")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, your <strong style="color:#0f172a;">${planName}</strong> subscription expired on <strong style="color:#0f172a;">${expiryDate}</strong>.`)}
        ${paragraph("Your account has been returned to the Free plan. You can upgrade again at any time to restore your paid features and credits.")}
        ${button(renewCheckoutUrl(plan, billingCycle), "Renew now")}
        ${paragraph("Your songs, themes and settings are kept, so you can pick up where you left off.", { color: "#94a3b8" })}
      `
    ),
  };
}

export function paymentFailedEmail(
  params: {
    userName: string;
    userEmail: string;
    planName: string;
    gracePeriodEndsAt?: string | null;
    retryUrl?: string;
  }
): SendEmailOptions {
  const { userName, userEmail, planName, gracePeriodEndsAt, retryUrl } = params;
  const graceDate = gracePeriodEndsAt
    ? new Date(gracePeriodEndsAt).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    })
    : null;
  return {
    to: userEmail,
    subject: `We couldn’t collect payment for your ${planName} subscription — MakeChurchEazy`,
    html: wrap(
      "Payment failed",
      `
        ${heading("Your payment didn’t go through")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, we couldn't process your payment for the <strong style="color:#0f172a;">${planName}</strong> subscription.`)}
        ${paragraph(graceDate
        ? `You can still use your paid plan. If we don’t receive payment by <strong style="color:#0f172a;">${graceDate}</strong>, your account will move to the Free plan.`
        : "You still have time to pay. If the payment doesn’t go through before your grace period ends, you’ll move to the free plan.")}
        ${paragraph("Please update your payment method or retry the payment. If the issue persists, contact your bank or payment provider.")}
        ${button(retryUrl || `${APP_URL}/billing`, "Review payment")}
      `
    ),
  };
}

export function subscriptionGracePeriodReminderEmail(
  params: {
    userName: string;
    userEmail: string;
    planName: string;
    gracePeriodEndsAt: string;
    dayNumber: 1 | 2 | 5;
    retryUrl?: string;
  }
): SendEmailOptions {
  const { userName, userEmail, planName, gracePeriodEndsAt, dayNumber, retryUrl } = params;
  const graceDate = new Date(gracePeriodEndsAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  let subject = "";
  let title = "";
  let message = "";

  if (dayNumber === 1) {
    subject = `Action Required: Your ${planName} subscription has expired (7-Day Grace Period Active) — MakeChurchEazy`;
    title = `Your 7-day grace period is active`;
    message = `Hi ${escapeEmailText(userName)}, your <strong style="color:#0f172a;">${planName}</strong> subscription has passed its renewal date. To ensure your church presentations and services continue without interruption, we have placed your account in a <strong>7-day grace period</strong> until <strong style="color:#0f172a;">${graceDate}</strong>. All paid features remain active during this period. Please renew before this date to maintain uninterrupted access.`;
  } else if (dayNumber === 2) {
    subject = `Reminder: 5 days left in your ${planName} grace period — MakeChurchEazy`;
    title = `5 days left in your grace period`;
    message = `Hi ${escapeEmailText(userName)}, this is a reminder that you have <strong>5 days remaining</strong> in your <strong style="color:#0f172a;">${planName}</strong> grace period. On <strong style="color:#0f172a;">${graceDate}</strong>, your subscription will be downgraded to the Free plan. Renew now to avoid any disruptions during your church services.`;
  } else {
    // Day 5
    subject = `Urgent: 2 days left to keep your ${planName} subscription — MakeChurchEazy`;
    title = `Final Notice: 2 days remaining`;
    message = `Hi ${escapeEmailText(userName)}, your 7-day grace period will end in <strong>2 days</strong> on <strong style="color:#0f172a;">${graceDate}</strong>. After this date, your account will return to the Free plan. Renew today to keep your offline projection, team access, and AI features active.`;
  }

  return {
    to: userEmail,
    subject,
    html: wrap(
      title,
      `
        ${heading(title)}
        ${paragraph(message)}
        ${button(retryUrl || `${APP_URL}/dashboard/billing`, "Renew Subscription Now")}
        ${paragraph("If you have already renewed or need help, reply to this email or contact support.", { color: "#94a3b8", mt: 16 })}
      `
    ),
  };
}

// ─── Trial Email Templates ──────────────────────────────────────────────────

interface TrialEmailParams {
  userName: string;
  userEmail: string;
  trialDays: number;
  trialEndsAt: string;
}

export function trialActivatedEmail(params: TrialEmailParams): SendEmailOptions {
  const { userName, userEmail, trialDays, trialEndsAt } = params;
  const endDate = new Date(trialEndsAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return {
    to: userEmail,
    subject: `Your ${trialDays}-day trial starts today`,
    html: wrap(
      "Your trial starts today.",
      `
        ${paragraph(`Hi ${escapeEmailText(userName)},`)}
        ${paragraph(`Our team has given your church ${trialDays} days to try MakeChurchEazy Growth. We hope it gives you a little more time to spend with your congregation each Sunday.`)}
        ${card([["Your trial ends", endDate]])}
        ${button(`${APP_URL}/downloads`, "Get MakeChurchEazy")}
        ${paragraph(`You won’t be charged when the trial ends.`)}
      `,
      churchBanner("Your trial", "starts today."),
    ),
  };
}

/** Sent to activated-trial experiment users before their first useful setup. */
export function activationRequiredWelcomeEmail(params: {
  userName: string;
  userEmail: string;
  trialDays: number;
  custom?: WelcomeEmailOverrides;
}): SendEmailOptions {
  const { userName, userEmail, trialDays, custom } = params;
  return {
    to: userEmail,
    subject: customWelcomeSubject("Your first MakeChurchEazy setup starts here", custom),
    html: wrap(
      "First setup",
      `
        ${heading("Let's get your first presentation running")}
        ${customWelcomeIntro(userName, custom) ?? ""}
        ${paragraph(`Hi ${escapeEmailText(userName)}, your MakeChurchEazy account is ready. Your Growth access starts when you connect OBS or present for the first time, so your trial time is reserved for when you can actually use the product.`)}
        ${card([
          ["First step", "Open MakeChurchEazy Desktop"],
          ["Then", "Connect OBS or vMix and present one verse"],
          ["Trial", `${trialDays} days after activation`],
        ])}
        ${button(`${APP_URL}/dashboard`, "Continue Setup")}
        ${paragraph(`If anything blocks you, reply to this email or use our <a href="${COMMUNITY_URL}" style="color:{{brand.primaryColor}};">community support</a>.`, { color: "#94a3b8" })}
      `,
    ),
  };
}

/** @deprecated Use trialActivatedEmail instead */
export const welcomeTrialActivatedEmail = trialActivatedEmail;

export function trialDay1ActivationEmail(params: TrialEmailParams): SendEmailOptions {
  const { userName, userEmail, trialEndsAt } = params;

  return {
    to: userEmail,
    subject: `Lyrics ready before service?`,
    html: wrap(
      "Test your lyrics before service starts.",
      `
        ${paragraph(`Hi ${escapeEmailText(userName)},`)}
        ${paragraph(`Most lyrics problems show up when service has already started: the song is not there, or the words are too small to read from the back.`)}
        ${paragraph(`Do this before the choir starts, or the day before:`)}
        ${steps([
          "Open OBS or vMix, and MakeChurchEazy. Make sure it shows <strong>Connected</strong>.",
          "Go to the <strong>Worship</strong> tab and add a new song. Paste the lyrics, or search for them online.",
          "Click the first slide. The lyrics appear on your screen.",
          "Ask someone to stand at the back and read it. If they squint, make the text bigger.",
        ])}
        ${setupNote()}
        ${button(`${APP_URL}/dashboard`, "Open MakeChurchEazy")}
        ${paragraph(`<strong>P.S.</strong> Tomorrow: what to do when the pastor calls a verse you did not plan.`)}
        ${trialLeftLine(trialEndsAt)}
      `,
      churchBanner("Lyrics ready", "before service?"),
    ),
  };
}

export function activationNudgeEmail(params: {
  userName: string;
  userEmail: string;
  trialDays: number;
  activationRequired?: boolean;
}): SendEmailOptions {
  const { userName, userEmail, trialDays, activationRequired = false } = params;
  return {
    to: userEmail,
    subject: "Need a hand getting MakeChurchEazy ready?",
    html: wrap(
      "Activation reminder",
      `
        ${heading("Let's get your first result")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, the fastest way to see MakeChurchEazy's value is to connect OBS or vMix and present one Bible verse. ${activationRequired ? `Your ${trialDays}-day trial starts when you first use it, so you have the full window to test it.` : "Your trial is already running, so this is a good time to try it."}`)}
        ${paragraph("1. Open MakeChurchEazy Desktop<br>2. Connect OBS or vMix<br>3. Open Bible and put one verse on screen")}
        ${button(`${APP_URL}/dashboard`, "Continue Setup")}
        ${paragraph(`If something stopped you, <a href="${APP_URL}/dashboard?activationSurvey=1" style="color:{{brand.primaryColor}};font-weight:600;">tell us what happened</a>.`, { color: "#94a3b8" })}
      `,
    ),
  };
}

/** The day after signup, to someone who has not put a verse on screen yet: one small step. */
export function firstVerseNudgeEmail(params: {
  userName: string;
  userEmail: string;
  /** Marketing emails carry a one-click unsubscribe link. */
  unsubscribeUrl?: string;
}): SendEmailOptions {
  const { userName, userEmail, unsubscribeUrl } = params;
  return {
    to: userEmail,
    // Not the welcome subject: the welcome retry matches on that one.
    subject: "Put your first Bible verse on screen",
    html: wrap(
      "Three steps. Nothing to build in OBS or vMix.",
      `
        ${paragraph(`Hi ${escapeEmailText(userName)},`)}
        ${paragraph(`Let's get one Bible verse on your screen today. That's the whole job.`)}
        ${paragraph(`You don't need to build anything in OBS or vMix. MakeChurchEazy adds what it needs and keeps it updated for you.`)}
        ${paragraph(`<strong>Do this:</strong>`)}
        ${steps([
          "Open OBS or vMix, then open the MakeChurchEazy dock. Wait for it to say <strong>Connected</strong>.",
          "Click the <strong>Bible</strong> tab and type <strong>psalm 23</strong>.",
          "Click any verse. It goes live on your screen straight away.",
        ])}
        ${button(`${APP_URL}/dashboard`, "Put a verse on screen")}
        ${paragraph(`Once that works, you have done the hard part. Lyrics and sermon notes follow the same pattern, and we will show you each one in the next few days.`)}
        ${paragraph(`Stuck on a step? Just <a href="mailto:${SUPPORT_EMAIL}">reply to this email</a> with one line and a real person will help you.`)}
        ${paragraph(`<strong>P.S.</strong> Tell us what your church uses the app for most: lyrics, Bible, or live stream. We'll send you the right tips first.`)}
        ${unsubscribeUrl ? unsubscribeFooter(unsubscribeUrl) : ""}
      `,
      churchBanner("Your first verse", "on screen."),
    ),
  };
}

export function trialDay3FeatureDiscoveryEmail(params: TrialEmailParams): SendEmailOptions {
  const { userName, userEmail, trialEndsAt } = params;

  return {
    to: userEmail,
    subject: `The pastor says "turn to Psalm 23"`,
    html: wrap(
      "Be ready for the verse you didn’t plan.",
      `
        ${paragraph(`Hi ${escapeEmailText(userName)},`)}
        ${paragraph(`The verse nobody planned is the stressful one. You have two quick ways to handle it.`)}
        ${paragraph(`<strong>Type it.</strong> In the Bible tab, type the book and chapter, for example <strong>psalm 23</strong>, and click the verse.`)}
        ${paragraph(`<strong>Let the app listen.</strong> Open <strong>Verse AI</strong>, choose your microphone and click <strong>Start Listening</strong>. When the pastor says a verse, it shows up as a suggestion. Tap it to put it on the screen.`)}
        ${paragraph(`One honest tip: read the verse before it goes to the congregation. Verse AI needs internet, so try it before Sunday.`)}
        ${button(`${APP_URL}/dashboard`, "Open MakeChurchEazy")}
        ${trialLeftLine(trialEndsAt)}
      `,
      churchBanner("Be ready for", "any verse."),
    ),
  };
}

export function trialDay5FeatureDrivingEmail(params: TrialEmailParams): SendEmailOptions {
  const { userName, userEmail, trialEndsAt } = params;

  return {
    to: userEmail,
    subject: `Keep Sunday’s message`,
    html: wrap(
      "The sermon ends on Sunday. The message doesn’t have to.",
      `
        ${paragraph(`Hi ${escapeEmailText(userName)},`)}
        ${paragraph(`Here is one idea for Monday. Next service, open <strong>Verse AI</strong> and click <strong>Start Listening</strong> while the pastor preaches. The words appear in <strong>Live Transcript</strong>.`)}
        ${paragraph(`After service, download the transcript (TXT or SRT) and share the verses and key points with your Bible study group.`)}
        ${paragraph(`It uses your credits and needs internet, so test it once before you rely on it.`)}
        ${button(`${APP_URL}/dashboard`, "Open MakeChurchEazy")}
        ${trialLeftLine(trialEndsAt)}
      `,
      churchBanner("Keep Sunday’s", "message."),
    ),
  };
}

export function trialEndingSoonEmail(params: TrialEmailParams): SendEmailOptions {
  const { userName, userEmail, trialDays, trialEndsAt } = params;
  const endDate = new Date(trialEndsAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return {
    to: userEmail,
    subject: `Your trial ends on ${endDate}`,
    html: wrap(
      "A reminder for your team.",
      `
        ${paragraph(`Hi ${escapeEmailText(userName)},`)}
        ${paragraph(`Your Growth trial ends on <strong>${endDate}</strong>, in ${trialDays} day${trialDays === 1 ? "" : "s"}. We hope it’s been helpful to your church.`)}
        ${paragraph(`To keep using Growth, choose a plan before then. Otherwise you’ll move to the free plan, which has room for fewer songs and videos.`)}
        ${button(`${APP_URL}/subscription/plans`, "Compare plans")}
      `,
      churchBanner("A reminder", "for your team."),
    ),
  };
}

export function trial1DayRemainingEmail(params: TrialEmailParams): SendEmailOptions {
  const { userName, userEmail, trialDays, trialEndsAt } = params;
  const endDate = new Date(trialEndsAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return {
    to: userEmail,
    subject: `Your MakeChurchEazy trial ends tomorrow`,
    html: wrap(
      "One more day.",
      `
        ${paragraph(`Hi ${escapeEmailText(userName)},`)}
        ${paragraph(`Thank you for trying MakeChurchEazy with your church. Tomorrow, <strong>${endDate}</strong>, is the last day of your Growth trial.`)}
        ${paragraph(`If you’d like to keep Growth, choose it before your trial ends. You can also stay with us on the free plan.`)}
        ${button(`${APP_URL}/subscription/plans`, "Compare plans")}
      `,
      churchBanner("One more", "day."),
    ),
  };
}

export function trialExpiredEmail(
  params: {
    userName: string;
    userEmail: string;
    freeCredits?: number;
  }
): SendEmailOptions {
  const { userName, userEmail, freeCredits = 25 } = params;
  return {
    to: userEmail,
    subject: `Your trial has ended. Here’s what happens next`,
    html: wrap(
      "Thank you for trying us.",
      `
        ${paragraph(`Hi ${escapeEmailText(userName)},`)}
        ${paragraph(`How did it go at church? Your Growth trial has ended and you’re now on the free plan.`)}
        ${paragraph(`You can still show songs and Bible verses during worship. Some songs and videos may be unavailable under the free plan, but the ones you saved haven’t been deleted.`)}
        ${card([["Monthly credits on Free", freeCredits.toLocaleString()]])}
        ${button(`${APP_URL}/subscription/plans`, "Compare plans")}
      `,
      churchBanner("Thank you", "for trying us."),
    ),
  };
}

export function reEngagementEmail(
  params: {
    userName: string;
    userEmail: string;
    /** Marketing emails carry a one-click unsubscribe link. */
    unsubscribeUrl?: string;
  }
): SendEmailOptions {
  const { userName, userEmail, unsubscribeUrl } = params;
  return {
    to: userEmail,
    subject: `How did your first service go?`,
    html: wrap(
      "We’d love to hear from you.",
      `
        ${paragraph(`Hi ${escapeEmailText(userName)},`)}
        ${paragraph(`It’s been a week since your trial ended. Did you get to use MakeChurchEazy at church?`)}
        ${paragraph(`If something didn’t work the way you hoped, <a href="mailto:${SUPPORT_EMAIL}">tell us what happened</a>. We’d love to help, even if you’re not ready to come back.`)}
        ${button(`${APP_URL}/subscription/plans`, "Compare plans")}
        ${unsubscribeUrl ? unsubscribeFooter(unsubscribeUrl) : ""}
      `,
      churchBanner("We’d love to", "hear from you."),
    ),
  };
}

export function inactiveNudgeEmail(
  params: {
    userName: string;
    userEmail: string;
    daysAway: number;
    /** Marketing emails carry a one-click unsubscribe link. */
    unsubscribeUrl?: string;
  }
): SendEmailOptions {
  const { userName, userEmail, daysAway, unsubscribeUrl } = params;
  return {
    to: userEmail,
    subject: `Did something get in the way?`,
    html: wrap(
      "Did something get in the way?",
      `
        ${paragraph(`Hi ${escapeEmailText(userName)},`)}
        ${paragraph(`It’s been ${daysAway} days since you last opened MakeChurchEazy. That’s normal. Sunday is busy.`)}
        ${paragraph(`If nothing showed on the screen, check these:`)}
        ${steps([
          "OBS or vMix is open, and MakeChurchEazy shows <strong>Connected</strong>.",
          "In the <strong>Bible</strong> tab, search a verse and click it.",
          `Still blank? <a href="mailto:${SUPPORT_EMAIL}">Reply to this email</a> with one line and we will help you fix it.`,
        ])}
        ${button(`${APP_URL}/dashboard`, "Open MakeChurchEazy")}
        ${unsubscribeUrl ? unsubscribeFooter(unsubscribeUrl) : ""}
      `,
      churchBanner("Did something", "get in the way?"),
    ),
  };
}

/**
 * A newsletter that opens with a problem churches know (a laptop that hangs mid-service) and then
 * introduces MakeChurchEazy. The story is written by the sender each time and passed in as
 * plain text (blank lines start a new paragraph); it is escaped here.
 */
export function churchProblemsNewsletterEmail(params: {
  userName: string;
  userEmail: string;
  storyText: string;
  unsubscribeUrl?: string;
}): SendEmailOptions {
  const { userName, userEmail, storyText, unsubscribeUrl } = params;
  const story = storyText
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => paragraph(escapeEmailText(block).replace(/\n/g, "<br />")))
    .join("");
  return {
    to: userEmail,
    subject: `Does your church laptop hang?`,
    html: wrap(
      "Does your church laptop hang on Sunday?",
      `
        ${paragraph(`Hi ${escapeEmailText(userName)},`)}
        ${paragraph(`You are in the middle of service. The Bible is open in one window, the lyrics in another, and OBS or vMix in a third. You switch, the laptop freezes, and the whole church is watching a stuck screen.`)}
        ${story}
        ${paragraph(`That is why MakeChurchEazy was built. It puts the Bible, praise and worship lyrics, lower thirds, countdowns and announcements in one place, beside OBS or vMix, so your team stops switching between apps.`)}
        ${paragraph(`It also adds and updates what it needs in OBS or vMix, so you do not build anything by hand.`)}
        ${button(`${APP_URL}/downloads`, "See how it works")}
        ${unsubscribeUrl ? unsubscribeFooter(unsubscribeUrl) : ""}
      `,
      churchBanner("Does your church", "laptop hang?"),
    ),
  };
}

// ─── Lifecycle Email Templates ──────────────────────────────────────────────

export function newDeviceLoginEmail(
  params: {
    userName: string;
    userEmail: string;
    deviceName: string;
    deviceOs: string;
    loginTime: string;
  }
): SendEmailOptions {
  const { userName, userEmail, deviceName, deviceOs, loginTime } = params;
  return {
    to: userEmail,
    subject: "New device connected to your MakeChurchEazy account",
    html: wrap(
      "New device login",
      `
        ${heading("New device connected")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, a new device was connected to your MakeChurchEazy account:`)}
        ${card([
        ["Device", `${deviceName} (${deviceOs})`],
        ["Login time", loginTime],
      ])
      }
        ${paragraph("If this wasn't you, please contact our support team immediately so we can secure your account.")}
        ${button(`mailto:${SUPPORT_EMAIL}`, "Contact support")}
        ${paragraph(`For your security, we recommend reviewing your <a href="${APP_URL}/settings" style="color:{{brand.primaryColor}};">account settings</a> and ensuring two-factor authentication is enabled.`, { color: "#94a3b8", mt: 16 })}
  `
    ),
  };
}

export function subscriptionExpiringSoonEmail(
  params: {
    userName: string;
    userEmail: string;
    planName: string;
    expiresAt: string;
    daysLeft: number;
    /** Plan id (basic, growth...) and cycle, so the button opens checkout for that plan. */
    plan?: string | null;
    billingCycle?: string | null;
  }
): SendEmailOptions {
  const { userName, userEmail, planName, expiresAt, daysLeft, plan, billingCycle } = params;
  const expiryDate = new Date(expiresAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return {
    to: userEmail,
    subject: `Your ${planName} subscription expires ${daysLeft <= 1 ? "tomorrow" : `in ${daysLeft} days`}`,
    html: wrap(
      "Subscription expiring",
      `
        ${heading("Subscription expiring soon")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, your <strong style="color:#0f172a;">${planName}</strong> subscription expires in <strong style="color:#0f172a;">${daysLeft} day${daysLeft === 1 ? "" : "s"}</strong> on ${expiryDate}.`)}
        ${paragraph("You can renew today without losing any days. Your next payment period starts when this one ends.")}
        ${button(renewCheckoutUrl(plan, billingCycle), "Renew now")}
        ${paragraph("If you don’t renew, your church will move to the free plan.", { color: "#94a3b8" })}
  `
    ),
  };
}

export function paymentReceiptEmail(
  params: {
    userName: string;
    userEmail: string;
    planName: string;
    amount: string;
    billingCycle: string;
    paidAt: string;
    receiptNumber: string;
    invoiceUrl?: string;
  }
): SendEmailOptions {
  const { userName, userEmail, planName, amount, billingCycle, paidAt, receiptNumber, invoiceUrl } = params;
  return {
    to: userEmail,
    subject: `Payment receipt — ${planName}`,
    html: wrap(
      "Payment receipt",
      `
        ${heading("Payment receipt")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, thank you for your payment. Here’s a receipt for your church’s records.`)}
        ${card([
        ["Plan", planName],
        ["Amount", amount],
        ["Billing cycle", billingCycle],
        ["Paid on", paidAt],
        ["Receipt number", receiptNumber],
      ])
      }
        ${invoiceUrl ? button(invoiceUrl, "View invoice") : ""}
        ${paragraph(`You can also view all receipts in your <a href="${APP_URL}/billing" style="color:{{brand.primaryColor}};">billing history</a>.`, { color: "#94a3b8" })}
  `
    ),
  };
}

export function hoursReceiptEmail(params: {
  userName: string;
  userEmail: string;
  hours: number;
  amount: string;
  paidAt: string;
  receiptNumber: string;
}): SendEmailOptions {
  return {
    to: params.userEmail,
    subject: `Payment receipt: ${params.hours} extra multi-stream hours`,
    html: wrap(
      "Payment receipt",
      `
        ${heading("Payment receipt")}
        ${paragraph(`Hi ${escapeEmailText(params.userName)}, thank you for your payment. Your extra multi-stream hours are ready to use. They never expire, and are only used after your plan's hours for the month run out.`)}
        ${card([
        ["Item", `${params.hours} extra multi-stream hours`],
        ["Amount", params.amount],
        ["Paid on", params.paidAt],
        ["Receipt number", params.receiptNumber],
      ])}
        ${button(`${APP_URL}/multistream-hours`, "See your hours")}
  `
    ),
  };
}

export function topupReceiptEmail(params: {
  userName: string;
  userEmail: string;
  credits: number;
  amount: string;
  paidAt: string;
  receiptNumber: string;
}): SendEmailOptions {
  const credits = params.credits.toLocaleString("en-US");
  return {
    to: params.userEmail,
    subject: `Payment receipt: ${credits} transcription credits`,
    html: wrap(
      "Payment receipt",
      `
        ${heading("Payment receipt")}
        ${paragraph(`Hi ${escapeEmailText(params.userName)}, thank you for your payment. Your credits have been added to your account.`)}
        ${card([
        ["Item", `${credits} transcription credits`],
        ["Amount", params.amount],
        ["Paid on", params.paidAt],
        ["Receipt number", params.receiptNumber],
      ])}
        ${button(`${APP_URL}/credits`, "See your credits")}
  `
    ),
  };
}

export function planUpgradeEmail(
  params: {
    userName: string;
    userEmail: string;
    fromPlan: string;
    toPlan: string;
    newFeatures: string[];
  }
): SendEmailOptions {
  const { userName, userEmail, fromPlan, toPlan, newFeatures } = params;
  const featuresList =
    newFeatures.length > 0
      ? `
        <table width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 4px;border-collapse:collapse;">
          ${newFeatures
            .map(
              (feature) => `
                <tr>
                  <td width="20" valign="top" style="padding:0 8px 8px 0;">
                    <span style="display:inline-block;width:18px;height:18px;border-radius:50%;background:#fff7ed;color:{{brand.accentColor}};font-size:12px;font-weight:800;line-height:18px;text-align:center;">•</span>
                  </td>
                  <td style="padding:0 0 8px;font-size:15px;color:${C.body};line-height:1.6;">
                    ${escapeEmailText(feature)}
                  </td>
                </tr>`
            )
            .join("")}
        </table>
      `
      : "";
  return {
    to: userEmail,
    subject: `Welcome to ${toPlan}!`,
    html: wrap(
      "Plan upgraded",
      `
        ${heading("Your new plan is ready")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, congratulations on upgrading from <strong style="color:#0f172a;">${fromPlan}</strong> to <strong style="color:#0f172a;">${toPlan}</strong>!`)}
        ${paragraph("Here’s what’s new for your team.")}
        ${featuresList}
        ${button(`${APP_URL}/dashboard`, "Open dashboard")}
        ${paragraph("You can start using your new plan today.", { color: "#94a3b8" })}
      `
    ),
  };
}

export function adminTemporaryPlanGrantedEmail(params: {
  userName: string;
  userEmail: string;
  previousPlan: string;
  newPlan: string;
  expiresAt: string;
  reason?: string;
}): SendEmailOptions {
  const { userName, userEmail, newPlan, expiresAt, reason } = params;
  const endDate = new Date(expiresAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const firstName = escapeEmailText(String(userName || "there").trim().split(/\s+/)[0] || "there");
  const plan = escapeEmailText(newPlan);

  return {
    to: userEmail,
    subject: `Enjoy ${newPlan} free until ${endDate}`,
    html: wrap(
      `You're on ${newPlan}`,
      `
        ${heading(`${firstName}, enjoy ${plan} on us`)}
        ${paragraph(`Our team has given your church free access to ${plan} until ${endDate}. Open MakeChurchEazy on your church computer to get started. If it’s already open, restart it.`)}
        ${reason ? paragraph(escapeEmailText(reason), { color: C.muted }) : ""}
        ${card([
          ["Your plan", plan],
          ["Free until", endDate],
          ["After that", "You move back to Free — no charge, nothing to cancel"],
        ])}
        ${paragraph(`Want to keep ${plan} after ${endDate}? You can continue any time from <a href="${APP_URL}/subscription/plans" style="color:{{brand.primaryColor}};">your plans page</a>.`, { color: C.muted })}
      `
    ),
  };
}

export function adminTemporaryPlanEndedEmail(params: {
  userName: string;
  userEmail: string;
  endedPlan: string;
  reason?: "expired" | "ended_by_admin";
}): SendEmailOptions {
  const { userName, userEmail, endedPlan, reason } = params;
  const endedByAdmin = reason === "ended_by_admin";

  return {
    to: userEmail,
    subject: "Your temporary MakeChurchEazy access has ended",
    html: wrap(
      "Temporary access ended",
      `
        ${heading("Temporary access ended")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, your temporary <strong style="color:#0f172a;">${endedPlan}</strong> access has ${endedByAdmin ? "been ended by an admin" : "expired"}.`)}
        ${card([
        ["Current plan", "Free"],
        ["What happens now", "Your account continues on the Free plan"],
      ])}
        ${paragraph("You can still show Bible verses and song lyrics during worship. Your free plan has room for fewer songs and videos.")}
        ${button(`${APP_URL}/subscription/plans`, "View Plans")}
      `
    ),
  };
}

export function ambassadorWelcomeEmail(params: {
  name: string;
  credits: number;
  expiresAt: string;
}): SendEmailOptions {
  const { name, credits, expiresAt } = params;
  return {
    to: "",
    subject: "Welcome to the MakeChurchEazy Ambassador Program",
    html: wrap(
      "Ambassador Program",
      `
        ${heading("Welcome, Ambassador!")}
        ${paragraph(`Hi ${escapeEmailText(name)},`)}
        ${paragraph("You have been selected as a <strong style=\"color:#1D4ED8;\">MakeChurchEazy Ambassador</strong>. We’re grateful you’re helping other churches get started.")}
        ${paragraph("<strong>Your ambassador benefits</strong>")}
        ${card([
        ["Plan", "Growth (Full Access)"],
        ["Credits", `${credits.toLocaleString()} credits`],
        ["Access Until", expiresAt],
      ])}
        ${paragraph("When a church asks how you use MakeChurchEazy, show them a song or Bible passage from your own Sunday service.")}
        ${button(`${APP_URL}/dashboard`, "Open dashboard")}
        ${paragraph("If you have any questions, reply to this email or contact our support team.", { color: "#94a3b8" })}
      `
    ),
  };
}

export interface DiscountOfferEmailParams {
  toEmail: string;
  name?: string;
  churchName?: string;
  headline?: string;
  discountPercent?: number;
  durationMonths?: number;
  trialExtensionDays?: number;
  promoCode?: string;
  claimUrl: string;
  planName?: string;
  billingCycle?: string;
  expiresAt?: string;
  customNote?: string;
  /** Marketing emails carry a one-click unsubscribe link. */
  unsubscribeUrl?: string;
}

export function discountOfferEmail(params: DiscountOfferEmailParams): SendEmailOptions {
  const {
    toEmail,
    name,
    churchName,
    headline,
    discountPercent,
    durationMonths = 1,
    trialExtensionDays,
    promoCode,
    claimUrl,
    planName = "Growth",
    billingCycle = "monthly",
    expiresAt,
    customNote,
    unsubscribeUrl,
  } = params;

  const recipientLabel = churchName || name || "Church Leader";
  const subject = headline || (discountPercent ? `Special Offer: ${discountPercent}% off MakeChurchEazy` : "Special Offer from MakeChurchEazy");

  let offerSummary = "";
  if (discountPercent) {
    offerSummary = `${discountPercent}% off for ${durationMonths} month${durationMonths > 1 ? "s" : ""}`;
  } else if (trialExtensionDays) {
    offerSummary = `${trialExtensionDays} extra days on your Free Trial`;
  }

  const cardRows: [string, string][] = [];
  if (planName) cardRows.push(["Plan", planName]);
  if (offerSummary) cardRows.push(["Discount", offerSummary]);
  if (billingCycle) cardRows.push(["Billing", billingCycle.charAt(0).toUpperCase() + billingCycle.slice(1)]);
  if (expiresAt) cardRows.push(["Expires On", new Date(expiresAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })]);

  const promoBox = promoCode
    ? `
      <div style="background:${C.surface};border:1px dashed {{brand.primaryColor}};border-radius:4px;padding:22px;text-align:center;margin:8px 0 24px;">
        <p style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:${C.muted};">Your promo code</p>
        <div style="font-family:'SFMono-Regular',Consolas,Menlo,monospace;font-size:26px;font-weight:700;letter-spacing:0.12em;color:{{brand.primaryColor}};">${promoCode}</div>
        <p style="margin:10px 0 0;font-size:15px;font-weight:600;color:${C.text};">${offerSummary}</p>
      </div>
    `
    : trialExtensionDays
      ? `
      <div style="background:${C.surface};border:1px dashed #22C55E;border-radius:4px;padding:22px;text-align:center;margin:8px 0 24px;">
        <p style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#15803D;">Trial extended</p>
        <div style="font-size:26px;font-weight:700;color:#15803D;">+${trialExtensionDays} days free</div>
        <p style="margin:10px 0 0;font-size:15px;font-weight:600;color:${C.text};">Your trial has been extended! Continue using all features without interruption.</p>
      </div>
    `
      : "";

  const html = wrap(
    "Special Discount",
    `
      <p style="margin:0 0 10px;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:{{brand.accentColor}};">Exclusive ministry offer</p>
      ${heading(headline || (discountPercent ? `Get ${discountPercent}% Off MakeChurchEazy` : "Special Discount For Your Ministry"))}
      ${paragraph(`Dear ${escapeEmailText(recipientLabel)},`)}
      ${paragraph(customNote || "We want to help your church present scripture, worship songs, and church media with complete excellence and zero stress. We've unlocked a special discount tailored for your ministry:")}
      ${promoBox}
      ${cardRows.length > 0 ? card(cardRows) : ""}
      ${button(claimUrl, "Claim discount &rarr;")}
      <p style="margin:0;font-size:14px;color:${C.muted};line-height:1.6;">
        Clicking the button will automatically apply your discount at checkout. You can also enter the promo code <strong>${promoCode || ""}</strong> on the plans page.
      </p>
      ${paragraph("If you have any questions or need setup assistance for your service, just reply directly to this email.", { color: "#94a3b8", mt: 24 })}
      ${unsubscribeUrl ? unsubscribeFooter(unsubscribeUrl) : ""}
    `
  );

  return {
    to: toEmail,
    subject,
    html,
  };
}


// ─── Win-back offer ladder emails ───────────────────────────────────────────

export interface OfferJourneyEmailParams {
  toEmail: string;
  name?: string;
  subject: string;
  title: string;
  message: string;
  /** Plain-language summary, e.g. "50% off for 1 month". */
  offerSummary: string;
  primary: { label: string; url: string };
  secondary?: { label: string; url: string } | null;
  promoCode?: string | null;
  /** When the offer closes (ISO). */
  closesAt: string;
  unsubscribeUrl: string;
  /** Big banner at the top; without it the email is plain text. */
  hero?: OfferHero;
}

const offerStyles = `
  .offer-action:hover {text-decoration:underline !important;}
  .offer-action:focus-visible {outline:3px solid ${C.surface};outline-offset:3px;}
  @media only screen and (max-width:560px) {
    .offer-title {font-size:36px !important;}
    .offer-copy {padding:20px 0 24px 24px !important;}
    .offer-ticket {padding:20px !important;}
    .offer-value {font-size:24px !important;}
    .offer-head {padding:24px 24px 8px !important;}
    .offer-shell {padding:0 !important;}
    .offer-separator {display:none !important;}
    .offer-end {display:block !important;}
  }
  @media only screen and (max-width:445px) {
    .offer-title {font-size:30px !important;}
    .offer-copy {padding:16px 0 20px 24px !important;}
  }
  @media only screen and (max-width:375px) {
    .offer-title {font-size:26px !important;}
    .offer-ticket {padding:16px !important;}
  }`;

function offerBanner(hero: OfferHero): string {
  const art = hero.isTrial ? "timi-trial-low-cut" : "timi-unlocked";
  return `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;background:{{brand.primaryColor}};border-collapse:collapse;">
      <tr><td class="offer-head" colspan="2" style="padding:28px 40px 0;">${wordmark("markLightUrl", C.surface, 21)}</td></tr>
      <tr>
        <td width="51%" valign="middle" class="offer-copy" style="width:51%;padding:24px 0 32px 40px;">
          <h1 class="offer-title" style="margin:0;font-family:${FONT};font-size:48px;line-height:1.05;letter-spacing:-0.045em;font-weight:800;color:${C.surface};">${escapeEmailText(hero.headline)}<br><span style="color:${C.offerGold};">${escapeEmailText(hero.highlight)}</span></h1>
        </td>
        <td width="49%" valign="bottom" style="width:49%;padding:${hero.isTrial ? "12px 12px 20px 0" : "12px 0 0"};line-height:0;font-size:0;">
          <img src="${EMAIL_ASSET_BASE}/${art}.png" alt="" width="${hero.isTrial ? 260 : 294}" style="display:block;width:100%;max-width:${hero.isTrial ? 260 : 294}px;height:auto;border:0;">
        </td>
      </tr>
    </table>`;
}

function offerTicket(hero: OfferHero, params: OfferJourneyEmailParams, until: string): string {
  const { primary, promoCode, secondary } = params;
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:${C.text};border-radius:6px;">
      <tr><td class="offer-ticket" style="padding:24px 28px;font-family:${FONT};color:${C.surface};">
        <h2 class="offer-value" style="margin:0 0 6px;font-size:28px;line-height:1.2;letter-spacing:-0.025em;color:${C.surface};">${escapeEmailText(hero.offer)}</h2>
        <p style="margin:0 0 18px;font-size:15px;line-height:1.5;color:${C.border};">${escapeEmailText(hero.terms)}</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
          <tr><td align="center" style="background:${C.offerGold};border-radius:4px;">
            <a class="offer-action" href="${escapeEmailText(primary.url)}" target="_blank" style="display:block;padding:15px 10px;font-family:${FONT};font-size:16px;font-weight:700;line-height:1.35;color:${C.text};text-decoration:none;">${escapeEmailText(hero.action)}&nbsp; &rarr;</a>
          </td></tr>
        </table>
        ${secondary ? `<p style="margin:12px 0 0;text-align:center;font-size:14px;"><a href="${escapeEmailText(secondary.url)}" style="color:${C.surface};">${escapeEmailText(secondary.label)}</a></p>` : ""}
        ${until || (secondary && promoCode) ? `<p style="margin:16px 0 0;padding-top:14px;border-top:1px dashed ${C.muted};font-size:13px;line-height:1.6;text-align:center;color:${C.border};">
          ${secondary && promoCode ? `<span style="display:inline-block;">Discount code&nbsp; <strong style="letter-spacing:0.04em;color:${C.surface};">${escapeEmailText(promoCode)}</strong></span>` : ""}
          ${until && secondary && promoCode ? '<span class="offer-separator">&nbsp;&nbsp;&middot;&nbsp;&nbsp;</span>' : ""}
          ${until ? `<span class="offer-end" style="display:inline-block;">Offer ends ${until}</span>` : ""}
        </p>` : ""}
      </td></tr>
    </table>`;
}

function offerFooter(url: string): string {
  const link = `color:${C.body};text-decoration:underline;`;
  return `
    <tr><td class="mce-pad" style="padding:22px 40px 26px;border-top:1px solid ${C.border};font-family:${FONT};background:${C.panel};font-size:12px;line-height:1.6;color:${C.body};">
      <p style="margin:0 0 8px;"><a href="{{brand.websiteUrl}}" style="${link}">{{brand.appName}}</a>
        &nbsp;&middot;&nbsp; <a href="{{brand.preferencesUrl}}" style="${link}">Preferences</a>
        &nbsp;&middot;&nbsp; <a href="${escapeEmailText(url)}" style="${link}">Unsubscribe</a></p>
      <p style="margin:0 0 8px;">{{#if recipient}}Sent to {{recipient}}. {{/if}}Unsubscribing won’t affect account, security or billing emails.</p>
      <p style="margin:0;">&copy; {{year}} {{brand.appName}}. All rights reserved.</p>
    </td></tr>`;
}

function formatEmailDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });
}

export function offerJourneyEmail(params: OfferJourneyEmailParams): SendEmailOptions {
  const { toEmail, name, subject, title, message, offerSummary, primary, secondary, promoCode, closesAt, unsubscribeUrl } = params;
  const greeting = name ? `Hi ${escapeEmailText(name)},` : "Hi there,";
  const until = formatEmailDate(closesAt);
  const promoBox = promoCode
    ? `<p style="margin:0 0 18px;font-size:13px;color:#64748b;">Your code, applied automatically when you use the button: <strong style="font-family:monospace;letter-spacing:0.06em;color:#0f172a;">${escapeEmailText(promoCode)}</strong></p>`
    : "";
  if (params.hero) {
    const hero = params.hero;
    return {
      to: toEmail,
      subject: hero.subject,
      html: wrap(
        escapeEmailText(hero.subject),
        `<p style="margin:0 0 10px;font-size:17px;font-weight:600;color:${C.text};">${greeting}</p>
         ${hero.intro.split(/\r?\n\s*\r?\n/).map((part) => paragraph(escapeEmailText(part))).join("")}
         ${offerTicket(hero, params, until)}
         <p style="margin:22px 0 0;font-size:14px;line-height:1.6;">${hero.isTrial ? 'Have a question? <a href="mailto:{{brand.supportEmail}}" style="color:{{brand.primaryColor}};font-weight:600;">Email our team</a>.' : 'Even if you’re not ready to come back, <a href="mailto:{{brand.supportEmail}}" style="color:{{brand.primaryColor}};font-weight:600;">we’d love to hear from you</a>.'}</p>`,
        offerBanner(hero),
        { preheader: hero.preheader, unsubscribeUrl, styles: offerStyles },
      ),
    };
  }
  const rows: [string, string][] = [["Your offer", escapeEmailText(offerSummary)]];
  if (until) rows.push(["Open until", until]);
  return {
    to: toEmail,
    subject,
    html: wrap(
      "Your offer",
      `
        ${heading(escapeEmailText(title))}
        ${paragraph(greeting)}
        ${paragraph(escapeEmailText(message), { mt: 10 })}
        ${card(rows)}
        ${promoBox}
        ${button(primary.url, escapeEmailText(primary.label))}
        ${secondary ? `<p style="margin:-10px 0 20px;font-size:14px;"><a href="${secondary.url}" style="color:{{brand.primaryColor}};font-weight:700;">${escapeEmailText(secondary.label)}</a></p>` : ""}
        ${paragraph(`Questions? Reply to this email or reach us at <a href="mailto:${SUPPORT_EMAIL}" style="color:{{brand.primaryColor}};">${SUPPORT_EMAIL}</a>.`, { color: "#94a3b8", mt: 8 })}
        ${unsubscribeFooter(unsubscribeUrl)}
      `
    ),
  };
}

export interface OfferFreePeriodEndingEmailParams {
  toEmail: string;
  name?: string;
  freeUntil: string;
  percentOff: number;
  discountMonths: number;
  ctaUrl: string;
  promoCode: string;
  unsubscribeUrl: string;
}

export function offerFreePeriodEndingEmail(params: OfferFreePeriodEndingEmailParams): SendEmailOptions {
  const { toEmail, name, freeUntil, percentOff, discountMonths, ctaUrl, promoCode, unsubscribeUrl } = params;
  const greeting = name ? `Hi ${escapeEmailText(name)},` : "Hi there,";
  const months = `${discountMonths} month${discountMonths === 1 ? "" : "s"}`;
  return {
    to: toEmail,
    subject: `Your free Basic period ends ${formatEmailDate(freeUntil) || "soon"}`,
    html: wrap(
      "Your free period is ending",
      `
        ${heading("Your free time on Basic ends soon")}
        ${paragraph(greeting)}
        ${paragraph(`Your free Basic period ends on ${formatEmailDate(freeUntil) || "soon"}. If your team found it useful, you can keep going with ${percentOff}% off for your first ${months}.`, { mt: 10 })}
        ${card([["Your offer", `${percentOff}% off for ${months}`], ["Code", escapeEmailText(promoCode)]])}
        ${button(ctaUrl, `Keep Basic at ${percentOff}% off`)}
        ${paragraph("If you don't subscribe, your account simply returns to the Free plan. Nothing is charged.", { color: "#94a3b8", mt: 8 })}
        ${unsubscribeFooter(unsubscribeUrl)}
      `
    ),
  };
}

export interface AdminBroadcastEmailParams {
  toEmail: string;
  subject: string;
  /** Plain text body; blank lines separate paragraphs. Ignored when `bodyHtml` is set. */
  bodyText: string;
  /** Raw HTML pasted by the admin — used as-is in place of `bodyText` when present. */
  bodyHtml?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  /** The grey line many inboxes show after the subject. Falls back to the app name and subject when empty. */
  preheader?: string;
  unsubscribeUrl: string;
  /** Attached discount: adds a code card and points the button at the plans page with the code applied. */
  discount?: BroadcastDiscount;
}

export interface BroadcastDiscount {
  code: string;
  percentOff: number;
  durationMonths: number;
  claimUrl: string;
}

/** The email an admin sends from Admin > Broadcast Email to a chosen audience. */
/**
 * Preview text for inboxes and phone notifications. Some mail apps skip anything marked
 * `display:none`, so this is squeezed to no height instead. The blank characters after it
 * fill the rest of the preview, so the body of the email does not run on behind it.
 */
function previewTextBlock(text: string): string {
  const filler = "&#847;&zwnj;&nbsp;".repeat(120);
  return `<div style="max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${C.page};">${escapeEmailText(text)}${filler}</div>`;
}

export function adminBroadcastEmail(params: AdminBroadcastEmailParams): SendEmailOptions {
  const { toEmail, subject, bodyText, bodyHtml, unsubscribeUrl, discount } = params;
  // A discount email always ends with a button that opens the plans page with the code applied.
  const ctaUrl = discount ? discount.claimUrl : params.ctaUrl;
  const ctaLabel = discount ? params.ctaLabel || `Claim ${discount.percentOff}% off` : params.ctaLabel;
  const content = bodyHtml
    ? bodyHtml
    : bodyText
        .split(/\n{2,}/)
        .map((block) => escapeEmailText(block.trim()).replace(/\n/g, "<br />"))
        .filter(Boolean)
        .map((block) => paragraph(block))
        .join("");

  const html = wrap(
      subject,
      `
        ${bodyHtml ? "" : heading(escapeEmailText(subject))}
        ${content}
        ${discount ? card([
          ["Discount", `${discount.percentOff}% off`],
          ["Code", escapeEmailText(discount.code)],
          ["Applies for", `${discount.durationMonths} month${discount.durationMonths === 1 ? "" : "s"}`],
        ]) : ""}
        ${ctaLabel && ctaUrl ? button(ctaUrl, ctaLabel) : ""}
        ${discount ? paragraph("The code is applied for you when you open the link. You can also enter it on the Plans page of your dashboard.", { color: "#94a3b8" }) : ""}
        ${unsubscribeFooter(unsubscribeUrl)}
      `
    );
  const preheader = params.preheader?.trim();
  return {
    to: toEmail,
    subject,
    // The unseen first line of the email is what inboxes show as the preview text.
    html: preheader ? html.replace(/<div style="display:none;[^>]*>[\s\S]*?<\/div>/, () => previewTextBlock(preheader)) : html,
  };
}

export interface AdminAccountActionEmailParams {
  toEmail: string;
  subject: string;
  intro: string;
  details?: string[];
  summaryRows?: [label: string, value: string][];
  /** A dashboard path such as "/support"; it is turned into a full link. */
  ctaPath?: string;
  ctaLabel?: string;
}

/** Tells a user that an administrator changed their account (Admin > Users actions). */
export function adminAccountActionEmail(params: AdminAccountActionEmailParams): SendEmailOptions {
  const { toEmail, subject, intro, details = [], summaryRows, ctaPath, ctaLabel } = params;
  const ctaUrl = ctaPath ? `${APP_URL.replace(/\/+$/, "")}${ctaPath}` : undefined;
  return {
    to: toEmail,
    subject,
    html: wrap(
      subject,
      `
        ${heading(escapeEmailText(subject))}
        ${paragraph(escapeEmailText(intro))}
        ${summaryRows && summaryRows.length > 0
          ? card(summaryRows.map(([label, value]) => [escapeEmailText(label), escapeEmailText(value)]))
          : ""}
        ${details.map((line) => paragraph(escapeEmailText(line))).join("")}
        ${ctaLabel && ctaUrl ? button(ctaUrl, ctaLabel) : ""}
      `
    ),
  };
}

// ── Live help sessions ───────────────────────────────────────────────────────

const LIVE_HELP_TOPIC_TEXT: Record<string, string> = {
  setup: "getting set up",
  problem: "a problem you are having",
  question: "a question about the app",
  other: "something else",
};

function liveHelpWhen(startsAt: Date): { date: string; lagosTime: string } {
  const date = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Lagos", weekday: "long", month: "long", day: "numeric" }).format(startsAt);
  const lagosTime = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit" }).format(startsAt);
  return { date, lagosTime };
}

function liveHelpCard(params: { startsAt: Date; zones: { label: string; time: string }[]; topic: string }): string {
  const { date, lagosTime } = liveHelpWhen(params.startsAt);
  return card([
    ["When", `${date}, ${lagosTime} Nigerian time`],
    ...params.zones.filter((z) => z.label !== "Nigeria").map((z): [string, string] => [z.label, z.time]),
    ["Length", "About 60 minutes"],
    ["Help with", LIVE_HELP_TOPIC_TEXT[params.topic] || "your question"],
  ]);
}

export function liveHelpConfirmationEmail(params: {
  userName: string;
  userEmail: string;
  day: string;
  startsAt: Date;
  zones: { label: string; time: string }[];
  meetUrl: string | null;
  calendarUrl: string;
  topic: string;
  weekly: boolean;
}): SendEmailOptions {
  const { userName, userEmail, day, startsAt, zones, meetUrl, calendarUrl, topic, weekly } = params;
  const { lagosTime } = liveHelpWhen(startsAt);
  return {
    to: userEmail,
    subject: `Your live help session: ${day}, ${lagosTime} Nigerian time`,
    html: wrap(
      "Your live help session is booked",
      `
        ${heading("You're booked for live help")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, we will help you live on Google Meet. Have the problem or question open on your screen so we can sort it out together.`)}
        ${liveHelpCard({ startsAt, zones, topic })}
        ${meetUrl
          ? button(meetUrl, "Open Google Meet")
          : paragraph("We will email you the Google Meet link before the session starts.")}
        ${paragraph(`<a href="${escapeEmailText(calendarUrl)}" style="color:{{brand.primaryColor}};">Add it to your Google Calendar</a>. We will also remind you an hour before.${weekly ? " You asked to be reminded every week, so we will do that until you cancel in your dashboard." : ""}`, { color: "#94a3b8" })}
      `
    ),
  };
}

export function liveHelpReminderEmail(params: {
  userName: string;
  userEmail: string;
  day: string;
  startsAt: Date;
  zones: { label: string; time: string }[];
  meetUrl: string;
  topic: string;
}): SendEmailOptions {
  const { userName, userEmail, startsAt, zones, meetUrl, topic } = params;
  const { lagosTime } = liveHelpWhen(startsAt);
  return {
    to: userEmail,
    subject: `Starting in about an hour: live help at ${lagosTime} Nigerian time`,
    html: wrap(
      "Your live help session starts soon",
      `
        ${heading("Your live help starts soon")}
        ${paragraph(`Hi ${escapeEmailText(userName)}, your live help session starts in about an hour. Join a few minutes early so we can start on time.`)}
        ${liveHelpCard({ startsAt, zones, topic })}
        ${button(meetUrl, "Open Google Meet")}
        ${paragraph("Can't make it? You can change or cancel your booking any time from your dashboard.", { color: "#94a3b8" })}
      `
    ),
  };
}

/** Videos on our YouTube channel that the download emails point to. */
const SETUP_GUIDE_URL = "https://www.youtube.com/watch?v=RxXiZNvOImk";
const TUTORIALS_URL = "https://www.youtube.com/playlist?list=PLVJjwjFozP1w";
const SETUP_VIDEOS = [
  { id: "xDelpK04B1U", image: "video-bible.jpg", title: "Put a Bible verse on screen", length: "4 min" },
  { id: "-q-0o-wSUbw", image: "video-worship.jpg", title: "Add your worship songs", length: "10 min" },
  { id: "-e6eqdLt8ww", image: "video-notes.jpg", title: "Show sermon notes and countdowns", length: "7 min" },
];

/** Light, centred layout shared by the two download emails: logo, picture, steps, one wide button. */
function setupLayout(params: {
  preheader: string;
  hero?: string;
  title: string;
  intro: string;
  rows: string[];
  cta: { href: string; label: string };
  secondary?: { href: string; label: string };
  unsubscribeUrl: string;
}): string {
  const { preheader, hero, title, intro, rows, cta, secondary, unsubscribeUrl } = params;
  const rule = `border-top:1px solid ${C.border};`;
  const link = "color:{{brand.primaryColor}};";
  return `
    <!doctype html>
    <html lang="en" xmlns="http://www.w3.org/1999/xhtml">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="x-apple-disable-message-reformatting">
        <meta name="color-scheme" content="light">
        <meta name="supported-color-schemes" content="light">
        <title>${preheader}</title>
        <style>
          a:focus-visible {outline:2px solid ${C.text};outline-offset:3px;}
          @media only screen and (max-width:620px) {
            .su-pad {padding-left:20px !important;padding-right:20px !important;}
            .su-title {font-size:27px !important;}
            .su-video {width:124px !important;}
            .su-video img {width:112px !important;}
          }
        </style>
      </head>
      <body style="margin:0;padding:0;background:${C.page};font-family:${FONT};-webkit-font-smoothing:antialiased;">
        <div style="display:none;max-height:0;overflow:hidden;color:transparent;opacity:0;">${preheader}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};border-collapse:collapse;">
          <tr><td align="center">
            <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;border-collapse:collapse;">
              <tr><td align="center" style="padding:24px 20px 22px;">${wordmark("markUrl", C.text, 24)}</td></tr>
              ${hero ? `<tr><td style="font-size:0;line-height:0;"><img src="${EMAIL_ASSET_BASE}/${hero}" width="600" alt="MakeChurchEazy running inside OBS Studio on a laptop" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>` : ""}
              <tr><td class="su-pad" style="padding:${hero ? 32 : 12}px 28px 28px;">
                <h1 class="su-title" style="margin:0 0 10px;font-family:${FONT};font-size:33px;font-weight:800;line-height:1.15;letter-spacing:-0.035em;color:${C.text};text-align:center;">${title}</h1>
                <p style="margin:0 0 28px;font-family:${FONT};font-size:17px;line-height:1.5;color:${C.body};text-align:center;">${intro}</p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
                  ${rows.map((row) => `<tr><td style="${rule}padding:18px 0;">${row}</td></tr>`).join("")}
                </table>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:10px 0 0;">
                  <tr><td align="center" style="border-radius:4px;background:{{brand.primaryColor}};">
                    <a href="${cta.href}" target="_blank" style="display:block;padding:17px 16px;font-family:${FONT};font-size:18px;font-weight:700;line-height:1.2;color:#FFFFFF;text-decoration:none;border-radius:4px;"><span style="font-size:15px;">&#9654;&#xFE0E;</span>&nbsp;&nbsp;${cta.label}</a>
                  </td></tr>
                </table>
                ${secondary ? `<p style="margin:18px 0 0;font-family:${FONT};font-size:16px;line-height:1.5;text-align:center;"><a href="${secondary.href}" target="_blank" style="${link}font-weight:700;text-decoration:none;">${secondary.label}</a></p>` : ""}
                <div style="${rule}margin:26px 0 18px;height:0;line-height:0;font-size:0;">&nbsp;</div>
                <p style="margin:0 0 8px;font-family:${FONT};font-size:15px;line-height:1.5;color:${C.muted};text-align:center;">Need help? <a href="mailto:{{brand.supportEmail}}" style="${link}text-decoration:underline;">Contact support</a></p>
                <p style="margin:0;font-family:${FONT};font-size:14px;line-height:1.5;text-align:center;"><a href="${unsubscribeUrl}" style="color:${C.muted};text-decoration:underline;">Unsubscribe</a></p>
              </td></tr>
            </table>
          </td></tr>
        </table>
      </body>
    </html>
  `.trim();
}

function setupTitle(greeting: string, name: string, end: string): string {
  return name
    ? `${greeting}, <span style="color:{{brand.primaryColor}};">${escapeEmailText(name)}${end}</span>`
    : `${greeting}${end}`;
}

/** One-click unsubscribe in the mail app itself, beside the link in the email. */
function unsubscribeHeaders(url: string): Record<string, string> {
  return { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
}

/** Sent straight after someone fills in the form on the download page. */
export function downloadThanksEmail(params: { email: string; name: string; unsubscribeUrl: string }): SendEmailOptions {
  const { email, name, unsubscribeUrl } = params;
  const step = (number: number, title: string, text: string) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr>
      <td width="70" style="width:70px;vertical-align:top;">
        <div style="width:48px;height:48px;line-height:48px;background:#DBEAFE;border-radius:4px;text-align:center;font-family:${FONT};font-size:25px;font-weight:800;color:{{brand.primaryColor}};">${number}</div>
      </td>
      <td style="vertical-align:middle;">
        <p style="margin:0 0 2px;font-family:${FONT};font-size:19px;font-weight:700;line-height:1.3;color:${C.text};">${title}</p>
        <p style="margin:0;font-family:${FONT};font-size:16px;line-height:1.45;color:${C.body};">${text}</p>
      </td>
    </tr></table>`;
  return {
    to: email,
    subject: "Thanks for downloading MakeChurchEazy",
    headers: unsubscribeHeaders(unsubscribeUrl),
    metadata: { lifecycle: "download_steps", emailType: "download_steps" },
    html: setupLayout({
      preheader: "You’re just three steps away from your first presentation.",
      hero: "download-hero.jpg",
      title: setupTitle("Thanks for downloading", name, "!"),
      intro: "You’re just three steps away from your first presentation.",
      rows: [
        step(1, "Install MakeChurchEazy", "Open the file you downloaded and run the installer."),
        step(2, "Sign in with this email", "Open the app and follow the steps on screen."),
        step(3, "Connect OBS or vMix", "Choose the one you use when the app asks. Don’t use either? Choose MakeChurchEazy Studio."),
      ],
      cta: { href: SETUP_GUIDE_URL, label: "Watch the setup guide" },
      secondary: { href: `${APP_URL}/download`, label: "Download again" },
      unsubscribeUrl,
    }),
  };
}

/** Sent once, when someone finishes onboarding in the app. */
export function setupTutorialsEmail(params: { email: string; name: string; unsubscribeUrl: string }): SendEmailOptions {
  const { email, name, unsubscribeUrl } = params;
  const rows = SETUP_VIDEOS.map(({ id, image, title, length }) => {
    const href = `https://www.youtube.com/watch?v=${id}`;
    return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr>
      <td class="su-video" width="220" style="width:220px;vertical-align:middle;">
        <a href="${href}" target="_blank" style="text-decoration:none;"><img src="${EMAIL_ASSET_BASE}/${image}" width="200" alt="" style="display:block;width:200px;height:auto;border:0;border-radius:4px;"></a>
      </td>
      <td style="vertical-align:middle;">
        <p style="margin:0 0 4px;font-family:${FONT};font-size:18px;font-weight:700;line-height:1.3;"><a href="${href}" target="_blank" style="color:${C.text};text-decoration:none;">${title}</a></p>
        <p style="margin:0;font-family:${FONT};font-size:15px;line-height:1.45;color:${C.muted};">${length} video</p>
      </td>
    </tr></table>`;
  });
  return {
    to: email,
    subject: "You’re all set. Watch this next",
    headers: unsubscribeHeaders(unsubscribeUrl),
    metadata: { lifecycle: "setup_tutorials", emailType: "setup_tutorials" },
    html: setupLayout({
      preheader: "Three short videos to get you ready for Sunday.",
      title: setupTitle("You’re all set", name, "!"),
      intro: "Three short videos to get you ready for Sunday.",
      rows,
      cta: { href: TUTORIALS_URL, label: "Watch all the tutorials" },
      unsubscribeUrl,
    }),
  };
}

/** The setup video the app itself shows beside "Connect to OBS" (desktop ObsManualSetup.tsx). */
const OBS_CONNECT_VIDEO_ID = "i-WnFFnuCMA";

/** Sent when OBS turned down the password someone used to connect (lib/obsPasswordEmail.ts). */
export function obsPasswordHelpEmail(params: { email: string; name: string; unsubscribeUrl: string }): SendEmailOptions {
  const { email, name, unsubscribeUrl } = params;
  const video = `https://youtu.be/${OBS_CONNECT_VIDEO_ID}?t=16`;
  const subheading = (text: string) => `<h2 style="margin:32px 0 12px;font-family:${FONT};font-size:18px;font-weight:700;line-height:1.3;color:${C.text};">${text}</h2>`;
  const cell = `font-family:${FONT};font-size:15px;line-height:1.55;`;
  const rows = [
    "Open OBS. At the top, click <strong>Tools</strong>, then <strong>WebSocket Server Settings</strong>.",
    "Make sure <strong>Enable WebSocket server</strong> is ticked.",
    "Untick <strong>Enable Authentication</strong>. This is the password setting.",
    "Click <strong>Apply</strong>, then <strong>OK</strong>.",
    "In MakeChurchEazy, leave the password box empty and connect again.",
  ].map((text, i) => `<tr>
      <td width="24" valign="top" style="width:24px;padding:0 0 8px;${cell}font-weight:700;color:{{brand.primaryColor}};">${i + 1}.</td>
      <td valign="top" style="padding:0 0 8px;${cell}color:${C.body};">${text}</td>
    </tr>`).join("");
  return {
    to: email,
    subject: "Can't connect to OBS? Here's a quick fix",
    headers: unsubscribeHeaders(unsubscribeUrl),
    metadata: { emailType: "obs_password_help" },
    html: wrap(
      "Watch a short tutorial, or turn off the password in OBS",
      `
        <p style="margin:0 0 8px;font-family:${FONT};font-size:13px;font-weight:700;line-height:1.4;color:{{brand.primaryColor}};">OBS connection help</p>
        ${heading("Can't connect to OBS?")}
        ${paragraph(`Hi ${name ? escapeEmailText(name) : "there"}, MakeChurchEazy tried to connect to OBS, but OBS did not accept the password. You can fix it in one of two ways. Already connected? You can ignore this email.`)}
        ${subheading("Option 1: Watch the tutorial")}
        ${paragraph("It shows you how to connect, step by step.")}
        <a href="${video}" target="_blank" style="display:block;margin:0 0 16px;text-decoration:none;"><img src="https://i.ytimg.com/vi/${OBS_CONNECT_VIDEO_ID}/maxresdefault.jpg" width="520" alt="Video: how to connect MakeChurchEazy to OBS" style="display:block;width:100%;max-width:520px;height:auto;border:0;border-radius:4px;"></a>
        ${button(video, "Watch the tutorial")}
        ${subheading("Option 2: Turn off the password in OBS")}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${rows}</table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:${C.surface};border:1px solid ${C.border};border-radius:4px;margin:12px 0 24px;">
          <tr><td style="padding:16px 20px;${cell}color:${C.body};">
            <strong style="font-size:16px;color:${C.text};">Only do this on a network you trust</strong><br>
            Without a password, other devices on your network may be able to control OBS. If guests use your Wi-Fi, keep the password on and type it into MakeChurchEazy instead. In OBS, <strong>Show Connect Info</strong> shows you the password.
          </td></tr>
        </table>
        ${paragraph(`Still stuck? Email <a href="mailto:{{brand.supportEmail}}" style="color:{{brand.primaryColor}};">{{brand.supportEmail}}</a> with a screenshot of what you see, and we'll help you.`)}
        <p style="margin:26px 0 0;font-size:12px;color:${C.body};line-height:1.6;">Don't want emails like this? <a href="${unsubscribeUrl}" style="color:${C.muted};text-decoration:underline;">Unsubscribe</a>. Account, security and billing emails will still reach you.</p>
      `,
    ),
  };
}
