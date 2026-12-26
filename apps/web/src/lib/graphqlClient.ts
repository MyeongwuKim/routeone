
import { Kind, print, type DocumentNode } from "graphql";
import type { TypedDocumentNode } from "@graphql-typed-document-node/core";
import { clearAuthToken, getAuthToken, isStoredAuthTokenCurrent } from "./authToken";
import { reportHandledWebError } from "@/monitoring/sentry";

const GRAPHQL_REQUEST_TIMEOUT_MS = getPositiveNumberEnv(
  import.meta.env.VITE_GRAPHQL_REQUEST_TIMEOUT_MS,
  12_000
);
const GRAPHQL_MAX_RETRY_COUNT = getNonNegativeIntegerEnv(
  import.meta.env.VITE_GRAPHQL_MAX_RETRY_COUNT,
  1
);
const GRAPHQL_RETRY_BASE_DELAY_MS = 600;
const GRAPHQL_RETRY_MAX_DELAY_MS = 5_000;
const RETRYABLE_HTTP_STATUS_CODES = new Set([408, 425, 429, 500, 502, 503, 504]);
const UNEXPECTED_SERVER_ERROR_MESSAGE =
  "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";

export type GraphQLRequestOptions = {

  authToken?: string | null;

  timeoutMs?: number;
  /** 최초 요청 이후 추가로 허용할 최대 재시도 횟수 */
  maxRetryCount?: number;

  retryDelayMs?: number;
};

type GraphQLResponse<TResult> = {
  data?: TResult;
  errors?: Array<{
    message: string;
    extensions?: {
      code?: unknown;
    };
  }>;
};

/**
 * GraphQL 오류 메시지와 오류 코드를 함께 보관하는 요청 오류 클래스다.
 */
export class GraphQLRequestError extends Error {
  retryable: boolean;
  status?: number;
  code?: string;

  constructor(
    message: string,
    options: { retryable: boolean; status?: number; code?: string }
  ) {
    super(message);
    this.name = "GraphQLRequestError";
    this.retryable = options.retryable;
    this.status = options.status;
    this.code = options.code;
  }
}

function getPositiveNumberEnv(value: string | undefined, fallback: number) {
  const parsedValue = Number(value);

  return Number.isFinite(parsedValue) && parsedValue > 0
    ? parsedValue
    : fallback;
}

function getNonNegativeIntegerEnv(value: string | undefined, fallback: number) {
  const parsedValue = Number(value);

  return Number.isFinite(parsedValue) && parsedValue >= 0
    ? Math.floor(parsedValue)
    : fallback;
}

function getPositiveNumberOption(value: number | undefined, fallback: number) {
  return Number.isFinite(value) && Number(value) > 0
    ? Number(value)
    : fallback;
}

function getNonNegativeIntegerOption(value: number | undefined, fallback: number) {
  return Number.isFinite(value) && Number(value) >= 0
    ? Math.floor(Number(value))
    : fallback;
}

/** 앱 브리지는 루트 상대 경로를 쓰고 외부 API는 빌드에서 지정한 HTTPS 주소만 허용한다. */
function getGraphQLEndpoint() {
  const configured = import.meta.env.VITE_GRAPHQL_ENDPOINT?.trim() || "/graphql";
  const endpoint = window.RouteOneRuntimeConfig?.graphqlEndpoint?.trim() || configured;
  const invalid = new GraphQLRequestError(UNEXPECTED_SERVER_ERROR_MESSAGE, { retryable: false });
  if (endpoint.includes("\\") || /[\r\n\t]/.test(endpoint)) throw invalid;
  if (endpoint.startsWith("/") && !endpoint.startsWith("//")) return endpoint;

  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw invalid;
  }
  const webProtocol = url.protocol === "https:" || (import.meta.env.DEV && url.protocol === "http:");
  if (!webProtocol || url.username || url.password ||
      (endpoint !== configured && url.origin !== window.location?.origin)) throw invalid;
  return url.href;
}

function sleep(ms: number) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function getRetryDelayMs(retryIndex: number, retryDelayMs?: number) {
  if (
    retryDelayMs !== undefined &&
    Number.isFinite(retryDelayMs) &&
    retryDelayMs >= 0
  ) {
    return retryDelayMs;
  }

  const exponentialDelay =
    GRAPHQL_RETRY_BASE_DELAY_MS * 2 ** Math.max(0, retryIndex);
  const jitterMs = Math.floor(Math.random() * 250);

  return Math.min(exponentialDelay + jitterMs, GRAPHQL_RETRY_MAX_DELAY_MS);
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}

export function isGraphQLRequestError(
  error: unknown
): error is GraphQLRequestError {
  return error instanceof GraphQLRequestError;
}

function isRetryableGraphQLError(error: unknown) {
  if (isGraphQLRequestError(error)) {
    return error.retryable;
  }

  return false;
}

function normalizeGraphQLRequestError(error: unknown) {
  if (isGraphQLRequestError(error)) {
    return error;
  }

  if (isAbortError(error)) {
    return new GraphQLRequestError(
      "서버 응답 시간이 초과됐어요. 잠시 후 다시 시도해 주세요.",
      { retryable: true }
    );
  }

  if (error instanceof TypeError) {
    return new GraphQLRequestError(
      "서버에 연결할 수 없어요. 네트워크 연결을 확인해 주세요.",
      { retryable: true }
    );
  }

  return error instanceof Error
    ? error
    : new Error("GraphQL 요청에 실패했어요.");
}

function isMutationDocument(document: DocumentNode) {
  return document.definitions.some(
    (definition) =>
      definition.kind === Kind.OPERATION_DEFINITION &&
      definition.operation === "mutation"
  );
}

function getGraphQLOperation(document: DocumentNode) {
  const definition = document.definitions.find(
    (candidate) => candidate.kind === Kind.OPERATION_DEFINITION
  );

  return {
    name:
      definition?.kind === Kind.OPERATION_DEFINITION
        ? (definition.name?.value ?? "anonymous")
        : "unknown",
    type:
      definition?.kind === Kind.OPERATION_DEFINITION
        ? definition.operation
        : "unknown",
  };
}

function reportFinalGraphQLRequestError(
  error: unknown,
  document: DocumentNode,
  retryCount: number
) {
  if (
    error instanceof GraphQLRequestError &&
    (error.code === "USER_FACING_ERROR" || error.code === "UNAUTHENTICATED")
  ) {
    return;
  }

  const operation = getGraphQLOperation(document);
  const requestError =
    error instanceof GraphQLRequestError ? error : undefined;

  reportHandledWebError(error, {
    source: "graphql-client",
    level: requestError?.retryable ? "warning" : "error",
    tags: {
      "graphql.operation.name": operation.name,
      "graphql.operation.type": operation.type,
      "graphql.retry_count": retryCount,
      "http.status_code": requestError?.status,
      "routeone.retryable": requestError?.retryable,
    },
  });
}

async function readGraphQLPayload<TResult>(response: Response) {
  try {
    return (await response.json()) as GraphQLResponse<TResult>;
  } catch (error) {
    if (response.ok && (isAbortError(error) || error instanceof TypeError)) {
      throw error;
    }

    if (RETRYABLE_HTTP_STATUS_CODES.has(response.status)) {
      throw new GraphQLRequestError(
        UNEXPECTED_SERVER_ERROR_MESSAGE,
        {
          retryable: true,
          status: response.status,
        }
      );
    }

    throw new GraphQLRequestError(UNEXPECTED_SERVER_ERROR_MESSAGE, {
      retryable: false,
      status: response.status,
    });
  }
}

async function executeGraphQLRequest<TResult>({
  endpoint,
  headers,
  body,
  timeoutMs,
}: {
  endpoint: string;
  headers: Record<string, string>;
  body: string;
  timeoutMs: number;
}) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      headers,
      body,
      signal: controller.signal,
    });
    const payload = await readGraphQLPayload<TResult>(response);

    if (!response.ok || payload.errors?.length) {
      const firstError = payload.errors?.[0];
      const errorCode = firstError?.extensions?.code;

      throw new GraphQLRequestError(
        firstError?.message ?? UNEXPECTED_SERVER_ERROR_MESSAGE,
        {
          retryable: RETRYABLE_HTTP_STATUS_CODES.has(response.status),
          status: response.status,
          code: typeof errorCode === "string" ? errorCode : undefined,
        }
      );
    }

    if (!payload.data) {
      throw new GraphQLRequestError(UNEXPECTED_SERVER_ERROR_MESSAGE, {
        retryable: false,
      });
    }

    return payload.data;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function requestGraphQL<TResult, TVariables>(
  document: TypedDocumentNode<TResult, TVariables>,
  variables?: TVariables,
  options?: GraphQLRequestOptions
) {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new GraphQLRequestError(
      "인터넷 연결이 끊어졌어요. 네트워크 연결을 확인해 주세요.",
      { retryable: false }
    );
  }

  const endpoint = getGraphQLEndpoint();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const token =
    options?.authToken === undefined ? getAuthToken() : options.authToken;

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const body = JSON.stringify({
    query: print(document),
    variables,
  });

  const timeoutMs = getPositiveNumberOption(
    options?.timeoutMs,
    GRAPHQL_REQUEST_TIMEOUT_MS
  );
  const maxRetryCount = getNonNegativeIntegerOption(
    options?.maxRetryCount,
    isMutationDocument(document) ? 0 : GRAPHQL_MAX_RETRY_COUNT
  );

  for (let retryCount = 0; retryCount <= maxRetryCount; retryCount += 1) {
    // 로그아웃 정리용으로 명시한 토큰은 유지하고, 일반 요청은 계정 전환 뒤 다시 보내지 않는다.
    if (retryCount > 0 && options?.authToken === undefined && token !== getAuthToken()) {
      throw new GraphQLRequestError("로그인 상태가 변경됐어요. 다시 시도해 주세요.", {
        retryable: false,
        code: "SESSION_CHANGED",
      });
    }
    try {
      return await executeGraphQLRequest<TResult>({
        endpoint,
        headers,
        body,
        timeoutMs,
      });
    } catch (error) {
      const requestError = normalizeGraphQLRequestError(error);
      // 이전 토큰으로 시작한 요청의 늦은 거절이 새 로그인까지 해제하지 않도록 비교한다.
      if (
        isGraphQLRequestError(requestError) &&
        requestError.code === "UNAUTHENTICATED" &&
        token &&
        isStoredAuthTokenCurrent(token)
      ) {
        clearAuthToken("expired");
      }
      const canRetry =
        retryCount < maxRetryCount &&
        isRetryableGraphQLError(requestError);

      if (!canRetry) {
        reportFinalGraphQLRequestError(requestError, document, retryCount);
        throw requestError;
      }

      await sleep(getRetryDelayMs(retryCount, options?.retryDelayMs));
    }
  }

  throw new Error(UNEXPECTED_SERVER_ERROR_MESSAGE);
}
