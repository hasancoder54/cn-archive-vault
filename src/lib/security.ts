import crypto from "node:crypto";

const DEV_FALLBACK_SECRET = "dev-only-insecure-secret-set-APP_SIGNING_SECRET-in-vercel";

function getSigningSecret(): string {
  const envSecret = process.env.APP_SIGNING_SECRET;
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (process.env.NODE_ENV === "production") {
    console.warn("[SECURITY] APP_SIGNING_SECRET is missing or too short in production!");
  }
  return DEV_FALLBACK_SECRET;
}

export function getClientIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim().slice(0, 64);

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return "127.0.0.1";
}

export function verifySameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!origin) {
    const fetchSite = request.headers.get("sec-fetch-site");
    if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
      return false;
    }
    return true;
  }
  if (!host) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    return originHost === host.toLowerCase();
  } catch {
    return false;
  }
}

export function constantTimeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function signHmacToken<T extends Record<string, unknown>>(
  payload: T,
  ttlSeconds: number
): string {
  const body = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    nonce: crypto.randomBytes(8).toString("hex"),
  };
  const encoded = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyHmacToken<T extends Record<string, unknown>>(
  token: string
): (T & { exp: number }) | null {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");

  if (!constantTimeEqual(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (typeof parsed.exp !== "number" || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed as T & { exp: number };
  } catch {
    return null;
  }
}

// =========================================================================
// Built-in Zero-External-Service SHA-256 Proof-of-Work Anti-Bot Challenge
// =========================================================================
const usedChallenges = new Set<string>();

function hashIpPrefix(ip: string): string {
  return crypto.createHash("sha256").update(ip + getSigningSecret()).digest("hex").slice(0, 16);
}

export function createPowChallenge(ip: string) {
  const salt = crypto.randomBytes(12).toString("hex");
  const jti = crypto.randomBytes(8).toString("hex");
  const difficultyHexZeros = 3; // 12 zero bits (~4096 hashes, ~10-25ms in browser WebCrypto)
  const token = signHmacToken(
    {
      kind: "pow",
      salt,
      jti,
      difficultyHexZeros,
      ipHash: hashIpPrefix(ip),
    },
    90
  );
  return { token, salt, difficultyHexZeros };
}

export function verifyPowChallenge(
  token: string | undefined,
  solution: string | undefined,
  ip: string
): boolean {
  if (!token || !solution || typeof solution !== "string" || solution.length > 32) {
    return false;
  }

  const payload = verifyHmacToken<{
    kind: string;
    salt: string;
    jti: string;
    difficultyHexZeros: number;
    ipHash: string;
  }>(token);

  if (!payload || payload.kind !== "pow") return false;
  if (payload.ipHash !== hashIpPrefix(ip)) return false;
  if (usedChallenges.has(payload.jti)) return false;

  const digest = crypto
    .createHash("sha256")
    .update(`${payload.salt}:${solution}`)
    .digest("hex");

  const prefix = "0".repeat(payload.difficultyHexZeros);
  if (!digest.startsWith(prefix)) return false;

  if (usedChallenges.size > 10_000) {
    usedChallenges.clear();
  }
  usedChallenges.add(payload.jti);
  return true;
}

export async function verifyTurnstileToken(
  token: string | undefined,
  ip: string
): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token || typeof token !== "string" || token.length < 10) return false;

  try {
    const form = new URLSearchParams();
    form.set("secret", secret);
    form.set("response", token);
    form.set("remoteip", ip);

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[/\\?%*:|"<> \r\n\t]+/g, "_").replace(/^_+/, "") || "archive-file";
}
