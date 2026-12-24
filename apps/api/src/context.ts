import type { FastifyRequest } from "fastify";
import type { PrismaClient, User } from "@prisma/client";
import { prisma } from "./lib/prisma.js";
import { allowsParallelLogin, readBearerToken, verifyAuthSession } from "./lib/auth.js";
import { AuthSessionError } from "./graphql/userFacingError.js";

export type GraphQLContext = {
  authenticatedUserId: string | null;
  authenticatedSessionExpiresAt: Date | null;
  parallelLoginId?: string;
  prisma: PrismaClient;
  user: User | null;
};

async function getAuthenticatedUserFromRequest(request?: FastifyRequest) {
  const token = readBearerToken(request?.headers.authorization);
  if (!token) {
    return null;
  }
  const session = verifyAuthSession(token);
  if (!session) {
    throw new AuthSessionError(
      "로그인 세션이 만료되었어요. 다시 로그인해 주세요."
    );
  }

  const user = await prisma.user.findUnique({
    where: {
      id: session.userId,
    },
  });

  if (!user) {
    throw new AuthSessionError(
      "로그인 세션이 만료되었어요. 다시 로그인해 주세요."
    );
  }
  // 동시 로그인도 서버의 폐기 기준을 따르고, 지정 계정의 역할이나 식별 정보가 바뀌면 거절한다.
  if (user.activeSessionId !== session.sessionId || (session.parallelLoginId && !allowsParallelLogin(user))) {
    throw new AuthSessionError(
      "다른 기기에서 로그인되어 로그아웃됐어요. 다시 로그인해 주세요."
    );
  }
  return { user, parallelLoginId: session.parallelLoginId, expiresAt: new Date(session.exp) };
}

export async function createContext(
  request?: FastifyRequest
): Promise<GraphQLContext> {
  const authenticatedSession = await getAuthenticatedUserFromRequest(request);

  return {
    authenticatedUserId: authenticatedSession?.user.id ?? null,
    parallelLoginId: authenticatedSession?.parallelLoginId,
    authenticatedSessionExpiresAt: authenticatedSession?.expiresAt ?? null,
    prisma,
    user: authenticatedSession?.user ?? null,
  };
}
