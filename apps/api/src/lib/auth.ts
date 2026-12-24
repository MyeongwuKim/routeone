import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { User } from "@prisma/client";
import type { GraphQLContext } from "../context.js";
import { UserFacingError } from "../graphql/userFacingError.js";

export type AuthTokenPayload = {
  userId: string;
  sessionId: string;
  parallelLoginId?: string;
  exp: number;
};

const TOKEN_PREFIX = "routeone";
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const PASSWORD_KEY_LENGTH = 64;

function getAuthSecret() {
  return (
    process.env.AUTH_TOKEN_SECRET ??
    process.env.AUTH_SECRET ??
    "routeone-local-dev-secret"
  );
}

function toBase64Url(value: string | Buffer) {
  return Buffer.from(value)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function fromBase64Url(value: string) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const paddingLength = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(`${normalized}${"=".repeat(paddingLength)}`, "base64").toString(
    "utf8"
  );
}

function signPayload(payload: string) {
  return toBase64Url(createHmac("sha256", getAuthSecret()).update(payload).digest());
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

export const DEFAULT_OWNER_GOOGLE_EMAIL = "routeonekim@gmail.com";

/** 심사 계정과 지정된 Google 운영자만 다른 기기의 로그인을 유지한다. */
export function allowsParallelLogin(user: Pick<User, "role" | "accountId" | "email">) {
  return (user.role === "REVIEWER" && user.accountId === "openapi") ||
    (user.role === "OWNER" && user.email?.toLowerCase() === DEFAULT_OWNER_GOOGLE_EMAIL);
}

/** 권한이나 비밀번호를 변경할 때 기존 기기의 토큰과 푸시 등록도 함께 폐기한다. */
export function revokeAccountSessions() {
  return {
    activeSessionId: null,
    pushDevices: {
      updateMany: { where: {}, data: { enabled: false, disabledAt: new Date() } },
    },
  };
}

export function normalizeAccountId(value: string) {
  return value.trim().toLowerCase();
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, PASSWORD_KEY_LENGTH).toString("hex");

  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, passwordHash: string) {
  const [salt, hash] = passwordHash.split(":");

  if (!salt || !hash) {
    return false;
  }

  const candidateHash = scryptSync(password, salt, PASSWORD_KEY_LENGTH).toString(
    "hex"
  );

  return safeEqual(candidateHash, hash);
}

/** 전달받은 로그인 세션 식별자로 7일짜리 토큰을 발급한다. 서버 세션 교체는 로그인 처리에서 수행한다. */
export function createAuthToken(userId: string, sessionId: string, parallelLoginId?: string) {
  const payload: AuthTokenPayload = {
    userId,
    sessionId,
    parallelLoginId,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));

  return `${TOKEN_PREFIX}.${encodedPayload}.${signPayload(encodedPayload)}`;
}

export function verifyAuthSession(token: string | null | undefined) {
  if (!token) {
    return null;
  }

  const [prefix, encodedPayload, signature] = token.split(".");

  if (
    prefix !== TOKEN_PREFIX ||
    !encodedPayload ||
    !signature ||
    !safeEqual(signature, signPayload(encodedPayload))
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(fromBase64Url(encodedPayload)) as AuthTokenPayload;

    if (
      typeof payload.userId !== "string" ||
      !payload.userId ||
      typeof payload.sessionId !== "string" ||
      !payload.sessionId ||
      (payload.parallelLoginId !== undefined && (typeof payload.parallelLoginId !== "string" || !payload.parallelLoginId)) ||
      typeof payload.exp !== "number" ||
      !Number.isFinite(payload.exp) ||
      payload.exp <= Date.now()
    ) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export function verifyAuthToken(token: string | null | undefined) {
  return verifyAuthSession(token)?.userId ?? null;
}

export function readBearerToken(authorization?: string | string[]) {
  const header = Array.isArray(authorization) ? authorization[0] : authorization;

  if (!header?.startsWith("Bearer ")) {
    return null;
  }

  return header.slice("Bearer ".length).trim() || null;
}

export function requireUser(context: GraphQLContext) {
  if (
    !context.authenticatedUserId ||
    !context.user ||
    context.authenticatedUserId !== context.user.id
  ) {
    throw new UserFacingError("로그인이 필요합니다.");
  }

  return context.user;
}

export function requireOwner(context: GraphQLContext) {
  const user = requireUser(context);

  if (user.role !== "OWNER") {
    throw new UserFacingError("운영자 권한이 필요합니다.");
  }

  return user;
}
