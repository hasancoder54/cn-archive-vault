import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export type RateLimitTier = "page" | "api" | "download" | "preview" | "login";

interface TierConfig {
  limit: number;
  windowSeconds: number;
}

const TIER_CONFIGS: Record<RateLimitTier, TierConfig> = {
  page: { limit: 120, windowSeconds: 60 },
  api: { limit: 60, windowSeconds: 60 },
  download: { limit: 12, windowSeconds: 60 },
  preview: { limit: 35, windowSeconds: 60 },
  login: { limit: 5, windowSeconds: 900 },
};

// Bounded in-memory sliding window store (safe against memory exhaustion)
const MAX_KEYS = 10_000;
const memoryBuckets = new Map<string, number[]>();
const cooldownMap = new Map<string, number>();

interface BruteForceRecord {
  failures: number;
  lockedUntil: number;
  lastAttempt: number;
}
const bruteForceMap = new Map<string, BruteForceRecord>();

export interface SecurityEvent {
  timestamp: string;
  type: "rate_limit" | "brute_force_lock" | "blocked_probe" | "download_issued" | "login_failed" | "login_success";
  ip: string;
  detail: string;
}

const securityEvents: SecurityEvent[] = [];

export function logSecurityEvent(
  type: SecurityEvent["type"],
  ip: string,
  detail: string
) {
  const maskedIp = ip.includes(".")
    ? ip.split(".").slice(0, 3).join(".") + ".***"
    : ip.slice(0, 12) + "***";

  securityEvents.unshift({
    timestamp: new Date().toISOString(),
    type,
    ip: maskedIp,
    detail: detail.slice(0, 160),
  });
  if (securityEvents.length > 100) {
    securityEvents.length = 100;
  }
}

export function getSecurityTelemetry() {
  return {
    activeTrackedKeys: memoryBuckets.size,
    activeLockouts: Array.from(bruteForceMap.values()).filter((v) => v.lockedUntil > Date.now()).length,
    redisEnabled: Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN),
    turnstileEnabled: Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY),
    recentEvents: securityEvents.slice(0, 40),
  };
}

let upstashLimiters: Record<RateLimitTier, Ratelimit> | null = null;

function getUpstashLimiters(): Record<RateLimitTier, Ratelimit> | null {
  if (upstashLimiters) return upstashLimiters;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  const redis = new Redis({ url, token });
  upstashLimiters = {
    page: new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(120, "60 s"), prefix: "rl:page" }),
    api: new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(60, "60 s"), prefix: "rl:api" }),
    download: new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(12, "60 s"), prefix: "rl:dl" }),
    preview: new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(35, "60 s"), prefix: "rl:pv" }),
    login: new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(5, "900 s"), prefix: "rl:login" }),
  };
  return upstashLimiters;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  retryAfterSeconds: number;
}

export async function checkRateLimit(
  tier: RateLimitTier,
  identifier: string
): Promise<RateLimitResult> {
  const cfg = TIER_CONFIGS[tier];
  const limiters = getUpstashLimiters();

  if (limiters) {
    try {
      const res = await limiters[tier].limit(identifier);
      const retryAfterSeconds = res.success
        ? 0
        : Math.max(1, Math.ceil((res.reset - Date.now()) / 1000));
      return {
        allowed: res.success,
        remaining: res.remaining,
        limit: res.limit,
        retryAfterSeconds,
      };
    } catch {
      // Fall back cleanly to memory limiter if Redis hiccups
    }
  }

  const now = Date.now();
  const windowMs = cfg.windowSeconds * 1000;
  const key = `${tier}:${identifier}`;

  if (memoryBuckets.size >= MAX_KEYS && !memoryBuckets.has(key)) {
    const oldestKey = memoryBuckets.keys().next().value;
    if (oldestKey) memoryBuckets.delete(oldestKey);
  }

  const timestamps = (memoryBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= cfg.limit) {
    const oldest = timestamps[0] || now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    memoryBuckets.set(key, timestamps);
    return {
      allowed: false,
      remaining: 0,
      limit: cfg.limit,
      retryAfterSeconds,
    };
  }

  timestamps.push(now);
  memoryBuckets.set(key, timestamps);
  return {
    allowed: true,
    remaining: Math.max(0, cfg.limit - timestamps.length),
    limit: cfg.limit,
    retryAfterSeconds: 0,
  };
}

/**
 * Prevents button spamming / double-click floods on the same file ID.
 */
export function checkFileCooldown(ip: string, fileId: string, cooldownMs = 3500): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const key = `${ip}:${fileId}`;
  const now = Date.now();
  if (cooldownMap.size >= MAX_KEYS && !cooldownMap.has(key)) {
    const oldest = cooldownMap.keys().next().value;
    if (oldest) cooldownMap.delete(oldest);
  }
  const expiresAt = cooldownMap.get(key) || 0;
  if (expiresAt > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((expiresAt - now) / 1000)),
    };
  }
  cooldownMap.set(key, now + cooldownMs);
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Exponential brute-force lockout protection for admin / sensitive auth endpoints.
 */
export function isAuthLocked(ip: string): { locked: boolean; retryAfterSeconds: number } {
  const rec = bruteForceMap.get(ip);
  if (!rec) return { locked: false, retryAfterSeconds: 0 };
  const now = Date.now();
  if (rec.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000)),
    };
  }
  return { locked: false, retryAfterSeconds: 0 };
}

export function recordAuthFailure(ip: string): { lockedUntil: number; failures: number } {
  const now = Date.now();
  if (bruteForceMap.size >= MAX_KEYS && !bruteForceMap.has(ip)) {
    const oldest = bruteForceMap.keys().next().value;
    if (oldest) bruteForceMap.delete(oldest);
  }
  const existing = bruteForceMap.get(ip) || { failures: 0, lockedUntil: 0, lastAttempt: 0 };
  const failures = existing.failures + 1;

  // Lockout schedule: 5+ fails -> 60s, 7+ -> 300s, 9+ -> 1800s, 12+ -> 7200s
  let lockSeconds = 0;
  if (failures >= 12) lockSeconds = 7200;
  else if (failures >= 9) lockSeconds = 1800;
  else if (failures >= 7) lockSeconds = 300;
  else if (failures >= 5) lockSeconds = 60;

  const lockedUntil = lockSeconds > 0 ? now + lockSeconds * 1000 : 0;
  bruteForceMap.set(ip, { failures, lockedUntil, lastAttempt: now });
  if (lockSeconds > 0) {
    logSecurityEvent("brute_force_lock", ip, `Locked for ${lockSeconds}s after ${failures} failed attempts`);
  } else {
    logSecurityEvent("login_failed", ip, `Failed login attempt #${failures}`);
  }
  return { lockedUntil, failures };
}

export function clearAuthFailures(ip: string) {
  bruteForceMap.delete(ip);
}
