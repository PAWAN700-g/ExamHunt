const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "unit-test-jwt-secret-key";

const emailService = require("../src/lib/emailService");
const otpService = require("../src/lib/otpService");
const redisClient = require("../src/config/redis");
const { protect } = require("../src/middleware/authMiddleware");
const prisma = require("../src/lib/prisma");

test("emailService detects Resend vs SMTP configuration without exposing secrets", () => {
  const resendEnv = {
    EMAIL_PROVIDER: "auto",
    RESEND_API_KEY: "re_test_key_hidden",
    EMAIL_FROM: "ExamHunt <onboarding@resend.dev>",
  };
  assert.equal(emailService.isEmailServiceConfigured(resendEnv), true);
  assert.equal(emailService.getEmailProviderName(resendEnv), "resend");
  const diag = emailService.getEmailDiagnostics(resendEnv);
  assert.equal(diag.configured, true);
  assert.equal(JSON.stringify(diag).includes("re_test_key_hidden"), false);

  const smtpEnv = {
    EMAIL_PROVIDER: "auto",
    EMAIL_USER: "dev@example.com",
    EMAIL_PASS: "smtp-secret",
  };
  assert.equal(emailService.getEmailProviderName(smtpEnv), "smtp");
  assert.equal(emailService.isEmailServiceConfigured({}), false);
});

test("emailService Resend sends with Bearer key, handles timeout, and scrubs errors", async () => {
  let capturedAuth = null;
  const mockOkFetch = async (url, init) => {
    assert.equal(url, emailService.RESEND_API_URL);
    capturedAuth = init.headers.Authorization;
    return new Response(JSON.stringify({ id: "email_123" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const sent = await emailService.sendViaResend(
    { to: "owner@example.com", subject: "Code", text: "Code 123456", html: "<p>123456</p>" },
    {
      env: { RESEND_API_KEY: "re_secret_abc", EMAIL_FROM: "ExamHunt <onboarding@resend.dev>" },
      fetchImpl: mockOkFetch,
    }
  );
  assert.equal(sent.provider, "resend");
  assert.equal(sent.messageId, "email_123");
  assert.equal(capturedAuth, "Bearer re_secret_abc");

  const mockFailFetch = async () =>
    new Response(JSON.stringify({ message: "Forbidden for re_secret_abc code 654321" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  await assert.rejects(
    () =>
      emailService.sendViaResend(
        { to: "owner@example.com", subject: "Code", text: "654321", html: "<p>654321</p>" },
        {
          env: { RESEND_API_KEY: "re_secret_abc", EMAIL_FROM: "ExamHunt <onboarding@resend.dev>" },
          fetchImpl: mockFailFetch,
        }
      ),
    (err) => {
      assert.equal(err.name, "EmailDeliveryError");
      assert.equal(err.message.includes("re_secret_abc"), false);
      assert.equal(err.message.includes("654321"), false);
      return true;
    }
  );

  const mockSlowFetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => {
        const err = new Error("Aborted");
        err.name = "AbortError";
        reject(err);
      });
    });
  await assert.rejects(
    () =>
      emailService.sendViaResend(
        { to: "owner@example.com", subject: "Timeout", text: "hi", html: "<p>hi</p>" },
        {
          env: { RESEND_API_KEY: "re_secret_abc", EMAIL_FROM: "ExamHunt <onboarding@resend.dev>" },
          fetchImpl: mockSlowFetch,
          timeoutMs: 25,
        }
      ),
    (err) => err.code === "EMAIL_TIMEOUT" && err.status === 504
  );
});

test("otpService isolates auth and pwreset namespaces and enforces atomic single-use", async () => {
  const email = `unit_ns_${Date.now()}@example.com`;
  const ch = await otpService.issueOtpChallenge(email, {
    namespace: otpService.OTP_NAMESPACES.PASSWORD_RESET,
  });
  assert.equal(ch.locked, false);
  assert.match(ch.otp, /^\d{6}$/);

  const wrongNs = await otpService.verifyOtpChallenge(email, ch.otp, {
    namespace: otpService.OTP_NAMESPACES.AUTH,
  });
  assert.equal(wrongNs.ok, false);
  assert.equal(wrongNs.status, 400);

  const [r1, r2] = await Promise.all([
    otpService.verifyOtpChallenge(email, ch.otp, {
      namespace: otpService.OTP_NAMESPACES.PASSWORD_RESET,
    }),
    otpService.verifyOtpChallenge(email, ch.otp, {
      namespace: otpService.OTP_NAMESPACES.PASSWORD_RESET,
    }),
  ]);
  const wins = [r1.ok, r2.ok].filter(Boolean).length;
  assert.equal(wins, 1);
});

test("protect rejects legacy JWTs without tokenVersion and mismatched tokenVersion", async () => {
  const origFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => ({
    id: "u-1",
    email: "student@example.com",
    role: "STUDENT",
    isActive: true,
    tokenVersion: 2,
  });

  try {
    const makeRes = () => {
      const res = { statusCode: 200, body: null };
      res.status = (c) => {
        res.statusCode = c;
        return res;
      };
      res.json = (b) => {
        res.body = b;
        return res;
      };
      return res;
    };

    const legacyJwt = jwt.sign({ userId: "u-1", role: "STUDENT" }, process.env.JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: "1h",
    });
    const resLegacy = makeRes();
    let nextCalled = false;
    await protect({ headers: { authorization: `Bearer ${legacyJwt}` } }, resLegacy, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(resLegacy.statusCode, 401);

    const staleJwt = jwt.sign(
      { userId: "u-1", role: "STUDENT", tokenVersion: 1 },
      process.env.JWT_SECRET,
      { algorithm: "HS256", expiresIn: "1h" }
    );
    const resStale = makeRes();
    await protect({ headers: { authorization: `Bearer ${staleJwt}` } }, resStale, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(resStale.statusCode, 401);

    const currentJwt = jwt.sign(
      { userId: "u-1", role: "STUDENT", tokenVersion: 2, tokenIssuedMs: Date.now() },
      process.env.JWT_SECRET,
      { algorithm: "HS256", expiresIn: "1h" }
    );
    const resOk = makeRes();
    await protect({ headers: { authorization: `Bearer ${currentJwt}` } }, resOk, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
  } finally {
    prisma.user.findUnique = origFindUnique;
  }
});

test("redis JWT revocation TTL dynamically exceeds long JWT_EXPIRES_IN", async () => {
  const prev = process.env.JWT_EXPIRES_IN;
  try {
    process.env.JWT_EXPIRES_IN = "30d";
    assert.ok(redisClient.getDefaultUserRevocationTtlSeconds() >= 30 * 24 * 60 * 60 + 3600);
  } finally {
    if (prev === undefined) delete process.env.JWT_EXPIRES_IN;
    else process.env.JWT_EXPIRES_IN = prev;
    await redisClient.shutdownRedis();
  }
});
