/**
 * emailProvider.ts — Transactional email delivery.
 *
 * When SMTP credentials are configured (SMTP_HOST, SMTP_USER, SMTP_PASS) mail is
 * sent through that mailbox, with Cloudflare Email Service as the fallback.
 * Otherwise Cloudflare is the only provider. Falls back to console in local
 * environments where neither is configured.
 */

import nodemailer from "nodemailer";

export type EmailProviderName = "smtp" | "cloudflare" | "ses" | "console";

export interface TransactionalEmailMessage {
  from: {
    email: string;
    name?: string;
  };
  to: string[];
  subject: string;
  html: string;
  text?: string;
  category?: string;
  /** Extra mail headers, e.g. List-Unsubscribe on marketing email. */
  headers?: Record<string, string>;
}

export interface EmailDeliveryResult {
  sent: boolean;
  provider: EmailProviderName;
  messageId?: string;
  error?: string;
}

function isSmtpConfigured(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.SMTP_HOST?.trim() && env.SMTP_USER?.trim() && env.SMTP_PASS);
}

function isCloudflareConfigured(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.CLOUDFLARE_EMAIL_ACCOUNT_ID && env.CLOUDFLARE_EMAIL_API_TOKEN);
}

/** Amazon SES through its SMTP interface (SES_SMTP_USER / SES_SMTP_PASS are SMTP credentials, not IAM keys). */
function isSesConfigured(env: NodeJS.ProcessEnv): boolean {
  return Boolean((env.SES_SMTP_HOST?.trim() || env.SES_REGION?.trim()) && env.SES_SMTP_USER?.trim() && env.SES_SMTP_PASS);
}

/**
 * Order: Cloudflare, SMTP mailbox, then Amazon SES as the last fallback.
 * Set EMAIL_PRIMARY_PROVIDER="ses" to try SES first instead.
 */
export function getEmailProviderChain(env: NodeJS.ProcessEnv = process.env): EmailProviderName[] {
  const chain: EmailProviderName[] = [];
  // Cloudflare Email Service sends from the dedicated notifications domain, which keeps the main
  // domain's reputation safe. The SMTP mailbox is the backup if Cloudflare fails.
  if (isCloudflareConfigured(env)) chain.push("cloudflare");
  if (isSmtpConfigured(env)) chain.push("smtp");
  if (isSesConfigured(env)) {
    if (env.EMAIL_PRIMARY_PROVIDER?.trim().toLowerCase() === "ses") chain.unshift("ses");
    else chain.push("ses");
  }
  return chain.length ? chain : ["console"];
}

/** The SMTP mailbox can only send as itself, so SMTP mail goes out from SMTP_FROM (or the login). */
function smtpSender(
  sender: TransactionalEmailMessage["from"],
  env: NodeJS.ProcessEnv,
): TransactionalEmailMessage["from"] {
  const email = (env.SMTP_FROM || env.SMTP_USER || sender.email).trim();
  return { email, name: env.SMTP_FROM_NAME?.trim() || sender.name };
}

export function resolveTransactionalSender(
  sender: TransactionalEmailMessage["from"],
  _env: NodeJS.ProcessEnv = process.env,
): TransactionalEmailMessage["from"] {
  return sender;
}

function failure(provider: EmailProviderName, error: unknown): EmailDeliveryResult {
  return {
    sent: false,
    provider,
    error: error instanceof Error ? error.message : String(error || "Unknown delivery failure"),
  };
}

async function sendWithCloudflare(message: TransactionalEmailMessage): Promise<EmailDeliveryResult> {
  const accountId = process.env.CLOUDFLARE_EMAIL_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_EMAIL_API_TOKEN?.trim();
  if (!accountId) return failure("cloudflare", "CLOUDFLARE_EMAIL_ACCOUNT_ID is not configured");
  if (!apiToken) return failure("cloudflare", "CLOUDFLARE_EMAIL_API_TOKEN is not configured");

  try {
    const payload = {
      from: message.from.name
        ? { address: message.from.email, name: message.from.name }
        : message.from.email,
      to: message.to,
      subject: message.subject,
      html: message.html,
      ...(message.text ? { text: message.text } : {}),
      ...(message.headers ? { headers: message.headers } : {}),
    };

    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/email/sending/send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
    );

    const body = await response.json().catch(() => null) as {
      success?: boolean;
      errors?: Array<{ code?: number; message?: string }>;
      messages?: Array<{ code?: number; message?: string }>;
      result?: {
        delivered?: string[];
        queued?: string[];
        message_id?: string;
        permanent_bounces?: string[];
        suppressed_recipients?: string[];
      } | null;
    } | null;

    if (!response.ok || body?.success !== true) {
      const errorDetails = body?.errors
        ?.map((entry) => entry.message || (entry.code ? `Cloudflare error ${entry.code}` : ""))
        .filter(Boolean)
        .join("; ");
      const msg = errorDetails || `Cloudflare Email Service returned HTTP ${response.status}`;
      console.error(`[email] Cloudflare send rejected (HTTP ${response.status}):`, msg, JSON.stringify(body));
      // Never lose an email over an optional header the service may not accept: try once without it.
      if (message.headers) return sendWithCloudflare({ ...message, headers: undefined });
      return failure("cloudflare", msg);
    }

    const accepted = new Set([
      ...(body.result?.delivered || []),
      ...(body.result?.queued || []),
    ].map((email) => email.toLowerCase()));

    if (message.to.some((email) => !accepted.has(email.toLowerCase()))) {
      const details = [
        body.result?.permanent_bounces?.length ? `Bounced: ${body.result.permanent_bounces.join(", ")}` : "",
        body.result?.suppressed_recipients?.length ? `Suppressed: ${body.result.suppressed_recipients.join(", ")}` : "",
      ].filter(Boolean).join("; ");
      return failure("cloudflare", `Cloudflare did not accept all recipients. ${details}`.trim());
    }

    return { sent: true, provider: "cloudflare", messageId: body.result?.message_id };
  } catch (error) {
    console.error("[email] Cloudflare network error:", error);
    return failure("cloudflare", error);
  }
}

let _smtpTransporter: nodemailer.Transporter | null = null;

function getSmtpTransporter(): nodemailer.Transporter {
  if (!_smtpTransporter) {
    const port = parseInt(process.env.SMTP_PORT || "465", 10);
    const secureSetting = process.env.SMTP_SECURE?.trim().toLowerCase();
    _smtpTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      // 465 is implicit TLS; 587/25 upgrade with STARTTLS.
      secure: secureSetting ? secureSetting === "true" : port === 465,
      auth: { user: process.env.SMTP_USER!.trim(), pass: process.env.SMTP_PASS! },
      pool: true,
      maxConnections: 3,
    });
  }
  return _smtpTransporter;
}

async function sendWithSmtp(message: TransactionalEmailMessage): Promise<EmailDeliveryResult> {
  try {
    const from = smtpSender(message.from, process.env);
    const info = await getSmtpTransporter().sendMail({
      from: from.name ? { address: from.email, name: from.name } : from.email,
      to: message.to,
      subject: message.subject,
      html: message.html,
      ...(message.text ? { text: message.text } : {}),
      ...(message.headers ? { headers: message.headers } : {}),
      ...(process.env.EMAIL_REPLY_TO?.trim() ? { replyTo: process.env.EMAIL_REPLY_TO.trim() } : {}),
    });
    const rejected = (info.rejected || []).map(String);
    if (rejected.length) {
      return failure("smtp", `SMTP server rejected: ${rejected.join(", ")}`);
    }
    return { sent: true, provider: "smtp", messageId: info.messageId };
  } catch (error) {
    console.error("[email] SMTP send error:", error);
    return failure("smtp", error);
  }
}

let _sesTransporter: nodemailer.Transporter | null = null;

function getSesTransporter(): nodemailer.Transporter {
  if (!_sesTransporter) {
    const host = process.env.SES_SMTP_HOST?.trim() || `email-smtp.${process.env.SES_REGION!.trim()}.amazonaws.com`;
    _sesTransporter = nodemailer.createTransport({
      host,
      port: 587,
      secure: false, // STARTTLS on 587
      requireTLS: true,
      auth: { user: process.env.SES_SMTP_USER!.trim(), pass: process.env.SES_SMTP_PASS! },
      pool: true,
      maxConnections: 3,
    });
  }
  return _sesTransporter;
}

async function sendWithSes(message: TransactionalEmailMessage): Promise<EmailDeliveryResult> {
  try {
    // SES can send as any address on a verified domain, so keep the normal sender.
    const from = message.from;
    const info = await getSesTransporter().sendMail({
      from: from.name ? { address: from.email, name: from.name } : from.email,
      to: message.to,
      subject: message.subject,
      html: message.html,
      ...(message.text ? { text: message.text } : {}),
      ...(message.headers ? { headers: message.headers } : {}),
      ...(process.env.EMAIL_REPLY_TO?.trim() ? { replyTo: process.env.EMAIL_REPLY_TO.trim() } : {}),
    });
    const rejected = (info.rejected || []).map(String);
    if (rejected.length) return failure("ses", `Amazon SES rejected: ${rejected.join(", ")}`);
    return { sent: true, provider: "ses", messageId: info.messageId };
  } catch (error) {
    console.error("[email] Amazon SES send error:", error);
    return failure("ses", error);
  }
}

export interface EmailProviderStatus {
  providers: EmailProviderName[];
  smtp: {
    configured: boolean;
    host: string | null;
    port: number | null;
    user: string | null;
    from: string | null;
    loginOk: boolean | null;
    error: string | null;
  };
  ses: {
    configured: boolean;
    host: string | null;
    user: string | null;
    loginOk: boolean | null;
    error: string | null;
  };
}

/** Which providers are active and whether the SMTP login works — for the admin email status check. */
export async function getEmailProviderStatus(): Promise<EmailProviderStatus> {
  const env = process.env;
  const configured = isSmtpConfigured(env);
  let loginOk: boolean | null = null;
  let error: string | null = null;
  if (configured) {
    try {
      await getSmtpTransporter().verify();
      loginOk = true;
    } catch (err) {
      loginOk = false;
      error = err instanceof Error ? err.message : String(err);
    }
  }
  const sesConfigured = isSesConfigured(env);
  let sesLoginOk: boolean | null = null;
  let sesError: string | null = null;
  if (sesConfigured) {
    try {
      await getSesTransporter().verify();
      sesLoginOk = true;
    } catch (err) {
      sesLoginOk = false;
      sesError = err instanceof Error ? err.message : String(err);
    }
  }
  return {
    ses: {
      configured: sesConfigured,
      host: sesConfigured ? env.SES_SMTP_HOST?.trim() || `email-smtp.${env.SES_REGION?.trim()}.amazonaws.com` : null,
      user: env.SES_SMTP_USER?.trim() || null,
      loginOk: sesLoginOk,
      error: sesError,
    },
    providers: getEmailProviderChain(env),
    smtp: {
      configured,
      host: env.SMTP_HOST?.trim() || null,
      port: env.SMTP_PORT ? parseInt(env.SMTP_PORT, 10) : null,
      user: env.SMTP_USER?.trim() || null,
      from: configured ? smtpSender({ email: "" }, env).email : null,
      loginOk,
      error,
    },
  };
}

async function sendWithProvider(
  provider: EmailProviderName,
  message: TransactionalEmailMessage,
): Promise<EmailDeliveryResult> {
  if (provider === "smtp") return sendWithSmtp(message);
  if (provider === "cloudflare") return sendWithCloudflare(message);
  if (provider === "ses") return sendWithSes(message);

  console.warn("[email] No email provider configured; email logged to console.");
  return failure("console", "No email provider configured");
}

export async function sendTransactionalEmail(
  message: TransactionalEmailMessage,
): Promise<EmailDeliveryResult> {
  let result: EmailDeliveryResult = failure("console", "No email provider configured");
  for (const provider of getEmailProviderChain()) {
    result = await sendWithProvider(provider, message);
    if (result.sent) return result;
    console.error(`[email] ${provider} delivery failed: ${result.error}`);
  }
  return result;
}
