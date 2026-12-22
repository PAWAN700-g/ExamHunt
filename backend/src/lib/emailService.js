const nodemailer = require("nodemailer");

const RESEND_API_URL = "https://api.resend.com/emails";
const EMAIL_REQUEST_TIMEOUT_MS = 10_000;

class EmailNotConfiguredError extends Error {
  constructor(message = "Email service is not configured on this server.") {
    super(message);
    this.name = "EmailNotConfiguredError";
    this.code = "EMAIL_NOT_CONFIGURED";
    this.status = 503;
  }
}

class EmailDeliveryError extends Error {
  constructor(
    message = "Unable to deliver email right now.",
    { code = "EMAIL_DELIVERY_FAILED", status = 502, provider = "unknown" } = {}
  ) {
    super(message);
    this.name = "EmailDeliveryError";
    this.code = code;
    this.status = status;
    this.provider = provider;
  }
}

function getTrimmedEnv(name, env = process.env) {
  const val = env && env[name];
  return typeof val === "string" ? val.trim() : "";
}

function scrubSensitiveEmailText(text) {
  return String(text || "")
    .replace(/\bre_[A-Za-z0-9_]+\b/g, "[REDACTED_RESEND_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/\b\d{6}\b/g, "[REDACTED_CODE]");
}

function hasResendConfig(env = process.env) {
  return Boolean(getTrimmedEnv("RESEND_API_KEY", env) && getTrimmedEnv("EMAIL_FROM", env));
}

function hasSmtpConfig(env = process.env) {
  return Boolean(getTrimmedEnv("EMAIL_USER", env) && getTrimmedEnv("EMAIL_PASS", env));
}

function resolveEmailProvider(env = process.env) {
  const explicit = getTrimmedEnv("EMAIL_PROVIDER", env).toLowerCase();

  if (explicit === "resend") {
    return hasResendConfig(env) ? "resend" : null;
  }

  if (explicit === "smtp") {
    return hasSmtpConfig(env) ? "smtp" : null;
  }

  if (explicit && explicit !== "auto") {
    return null;
  }

  if (hasResendConfig(env)) {
    return "resend";
  }

  if (hasSmtpConfig(env)) {
    return "smtp";
  }

  return null;
}

function isEmailServiceConfigured(env = process.env) {
  return resolveEmailProvider(env) !== null;
}

function getEmailProviderName(env = process.env) {
  return resolveEmailProvider(env) || "unconfigured";
}

function getEmailDiagnostics(env = process.env) {
  const explicitProvider = getTrimmedEnv("EMAIL_PROVIDER", env).toLowerCase() || "auto";
  return {
    configured: isEmailServiceConfigured(env),
    activeProvider: getEmailProviderName(env),
    requestedProvider: explicitProvider,
    hasResendApiKey: Boolean(getTrimmedEnv("RESEND_API_KEY", env)),
    hasEmailFrom: Boolean(getTrimmedEnv("EMAIL_FROM", env)),
    hasSmtpCredentials: hasSmtpConfig(env),
  };
}

function createSmtpTransporter(env = process.env) {
  if (!hasSmtpConfig(env)) {
    return null;
  }

  const emailUser = getTrimmedEnv("EMAIL_USER", env);
  const emailPass = getTrimmedEnv("EMAIL_PASS", env);
  const smtpHost = getTrimmedEnv("SMTP_HOST", env);

  if (smtpHost) {
    return nodemailer.createTransport({
      host: smtpHost,
      port: Number(getTrimmedEnv("SMTP_PORT", env) || 587),
      secure: getTrimmedEnv("SMTP_SECURE", env).toLowerCase() === "true",
      connectionTimeout: EMAIL_REQUEST_TIMEOUT_MS,
      greetingTimeout: EMAIL_REQUEST_TIMEOUT_MS,
      socketTimeout: EMAIL_REQUEST_TIMEOUT_MS,
      auth: {
        user: emailUser,
        pass: emailPass,
      },
    });
  }

  return nodemailer.createTransport({
    service: getTrimmedEnv("EMAIL_SERVICE", env) || "gmail",
    connectionTimeout: EMAIL_REQUEST_TIMEOUT_MS,
    greetingTimeout: EMAIL_REQUEST_TIMEOUT_MS,
    socketTimeout: EMAIL_REQUEST_TIMEOUT_MS,
    auth: {
      user: emailUser,
      pass: emailPass,
    },
  });
}

async function sendViaResend(
  { to, subject, html, text },
  {
    env = process.env,
    fetchImpl = globalThis.fetch,
    timeoutMs = EMAIL_REQUEST_TIMEOUT_MS,
  } = {}
) {
  const apiKey = getTrimmedEnv("RESEND_API_KEY", env);
  const from = getTrimmedEnv("EMAIL_FROM", env);

  if (!apiKey || !from) {
    throw new EmailNotConfiguredError(
      "Resend email service requires RESEND_API_KEY and EMAIL_FROM."
    );
  }

  if (typeof fetchImpl !== "function") {
    throw new EmailDeliveryError("Fetch API is unavailable for Resend delivery.", {
      code: "FETCH_UNAVAILABLE",
      status: 500,
      provider: "resend",
    });
  }

  const controller = new AbortController();
  const effectiveTimeoutMs =
    Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0
      ? Number(timeoutMs)
      : EMAIL_REQUEST_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), effectiveTimeoutMs);
  if (typeof timer.unref === "function") {
    timer.unref();
  }

  try {
    const response = await fetchImpl(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "User-Agent": "ExamHunt-Backend/1.0",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
        text,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let safeReason = `Resend API rejected the request with HTTP ${response.status}.`;
      try {
        const rawBody = await response.text();
        if (rawBody) {
          const parsed = JSON.parse(rawBody);
          const msg = parsed?.message || parsed?.error?.message || parsed?.name;
          if (msg) {
            safeReason = `Resend API error (HTTP ${response.status}): ${scrubSensitiveEmailText(msg)}`;
          }
        }
      } catch {
        // Ignore body parse errors and keep generic safe reason
      }
      throw new EmailDeliveryError(safeReason, {
        code: "RESEND_API_ERROR",
        status: response.status >= 400 && response.status < 500 ? 502 : 503,
        provider: "resend",
      });
    }

    let data = {};
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    return {
      provider: "resend",
      messageId: data?.id ? String(data.id) : null,
    };
  } catch (err) {
    if (err instanceof EmailDeliveryError || err instanceof EmailNotConfiguredError) {
      throw err;
    }
    if (err && (err.name === "AbortError" || err.code === "ABORT_ERR")) {
      throw new EmailDeliveryError(
        "Email provider request timed out.",
        {
          code: "EMAIL_TIMEOUT",
          status: 504,
          provider: "resend",
        }
      );
    }
    throw new EmailDeliveryError(
      `Email delivery failed: ${scrubSensitiveEmailText(err?.message || "network error")}`,
      {
        code: err?.code ? String(err.code) : "EMAIL_NETWORK_ERROR",
        status: 502,
        provider: "resend",
      }
    );
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaSmtp({ to, subject, html, text }, { env = process.env, transporter } = {}) {
  const activeTransporter = transporter || createSmtpTransporter(env);
  if (!activeTransporter) {
    throw new EmailNotConfiguredError("SMTP email service is not configured on this server.");
  }

  const from =
    getTrimmedEnv("EMAIL_FROM", env) || `"ExamHunt" <${getTrimmedEnv("EMAIL_USER", env)}>`;

  try {
    const info = await activeTransporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });
    return {
      provider: "smtp",
      messageId: info?.messageId ? String(info.messageId) : null,
    };
  } catch (err) {
    throw new EmailDeliveryError(
      `SMTP delivery failed: ${scrubSensitiveEmailText(err?.message || "sendMail error")}`,
      {
        code: err?.code ? String(err.code) : "SMTP_ERROR",
        status: 502,
        provider: "smtp",
      }
    );
  }
}

async function sendTransactionalEmail(payload, options = {}) {
  const env = options.env || process.env;
  const provider = resolveEmailProvider(env);

  if (!provider) {
    throw new EmailNotConfiguredError(
      "Email service is not configured on this server."
    );
  }

  if (provider === "resend") {
    return sendViaResend(payload, options);
  }

  return sendViaSmtp(payload, options);
}

module.exports = {
  RESEND_API_URL,
  EMAIL_REQUEST_TIMEOUT_MS,
  EmailNotConfiguredError,
  EmailDeliveryError,
  resolveEmailProvider,
  isEmailServiceConfigured,
  getEmailProviderName,
  getEmailDiagnostics,
  createSmtpTransporter,
  sendViaResend,
  sendViaSmtp,
  sendTransactionalEmail,
};
