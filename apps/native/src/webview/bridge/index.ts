import type { WebViewMessageEvent } from "react-native-webview";
import { handleNativeAppInfoRequest } from "./appInfoBridge";
import { handleNativeAuthTokenMessage } from "./authTokenBridge";
import { handleNativeExternalUrlRequest } from "./externalLinkBridge";
import { handleNativeFetchRequest, NATIVE_GRAPHQL_ENDPOINT } from "./fetchBridge";
import { handleNativeFestivalNotificationSyncRequest } from "./festivalNotificationBridge";
import { ROUTEONE_WEBVIEW_BRIDGE_SCRIPT } from "./injectedScript";
import { handleNativeLocationRequest } from "./locationBridge";
import {
  isNativeAppLanguageMessage,
  isNativeAppInfoRequest,
  isNativeAuthTokenMessage,
  isNativeBridgeReadyMessage,
  isNativeDeliveredNotificationHistoryRequest,
  isNativeExternalUrlRequest,
  isNativeFestivalNotificationSyncRequest,
  isNativeFetchRequest,
  isNativeLocationRequest,
  isNativeLoginRequest,
  isNativeNotificationBadgeMessage,
  isNativePhotoUploadRequest,
  isNativePhotoRequest,
  isNativePushTokenRequest,
  isNativeRouteArrivalNotificationSyncRequest,
  isNativeRouteArrivalTestLocationRequest,
  isNativeRouteReviewNotificationSyncRequest,
  isNativeSaveImageRequest,
} from "./messageGuards";
import { handleNativePushTokenRequest } from "./pushTokenBridge";
import { handleNativeNotificationBadgeMessage } from "./notificationBadgeBridge";
import {
  handleNativeDeliveredNotificationHistoryRequest,
  handleNativeRouteArrivalNotificationSyncRequest,
  handleNativeRouteArrivalTestLocationRequest,
} from "./routeArrivalNotificationBridge";
import { handleNativeRouteReviewNotificationSyncRequest } from "./routeReviewNotificationBridge";
import { handleNativeVideoRequest, isNativeVideoRequest } from "./videoBridge";
import { handleNativeSaveImageRequest } from "./saveImageBridge";
import type {
  NativeAppInfoContext,
  NativeAppLanguage,
  WebViewRef
} from "./types";
import {
  handleNativePhotoRequest,
  handleNativePhotoUploadRequest,
} from "./visitPhotoBridge";

export { ROUTEONE_WEBVIEW_BRIDGE_SCRIPT };

type NativeBridgeHandlers = {
  activeAuthSessionId?: string | null;
  locationTestModeEnabled?: boolean;
  onAppLanguageChange?: (language: NativeAppLanguage) => Promise<void> | void;
  onAuthSessionChange?: (session: {
    token: string | null;
    expiresAt: number | null;
    sessionId: string | null;
    reason: "logout" | "expired" | null;
  }) => void;
  onLoginRequest?: () => void;
};

export async function handleNativeBridgeMessage(
  event: WebViewMessageEvent,
  webViewRef: WebViewRef,
  appInfoContext: NativeAppInfoContext,
  handlers: NativeBridgeHandlers = {}
) {
  let message: unknown;

  try {
    message = JSON.parse(event.nativeEvent.data);
  } catch {
    return;
  }

  if (isNativeBridgeReadyMessage(message)) {
    console.log(
      `[routeone-native-bridge] ready graphql=${message.graphqlEndpoint ?? "/graphql"} target=${NATIVE_GRAPHQL_ENDPOINT} variant=${message.appVariant ?? "dev"} webBundleChannel=${message.webBundleChannel ?? "dev"} manifest=${message.webBundleManifestUrl ?? "none"}`
    );
    return;
  }

  if (isNativeAppLanguageMessage(message)) {
    await handlers.onAppLanguageChange?.(message.language);
    return;
  }

  if (isNativeAuthTokenMessage(message)) {
    if (
      !message.token?.trim() &&
      Boolean(handlers.activeAuthSessionId) &&
      message.sessionId.trim() === handlers.activeAuthSessionId
    ) {
      handlers.onAuthSessionChange?.({
        token: null,
        expiresAt: null,
        sessionId: null,
        reason: message.reason ?? "logout"
      });
    }

    const session = await handleNativeAuthTokenMessage(message);
    handlers.onAuthSessionChange?.(session);
    return;
  }

  if (isNativeLoginRequest(message)) {
    handlers.onLoginRequest?.();
    return;
  }

  if (isNativeAppInfoRequest(message)) {
    await handleNativeAppInfoRequest(message, webViewRef, appInfoContext);
    return;
  }

  if (isNativeLocationRequest(message)) {
    await handleNativeLocationRequest(
      message,
      webViewRef,
      handlers.locationTestModeEnabled === true
    );
    return;
  }

  if (isNativePhotoRequest(message)) {
    await handleNativePhotoRequest(message, webViewRef);
    return;
  }

  if (isNativePhotoUploadRequest(message)) {
    await handleNativePhotoUploadRequest(message, webViewRef);
    return;
  }

  if (isNativeRouteArrivalNotificationSyncRequest(message)) {
    await handleNativeRouteArrivalNotificationSyncRequest(message, webViewRef);
    return;
  }

  if (isNativeRouteArrivalTestLocationRequest(message)) {
    await handleNativeRouteArrivalTestLocationRequest(
      message,
      webViewRef,
      handlers.locationTestModeEnabled === true
    );
    return;
  }

  if (isNativeDeliveredNotificationHistoryRequest(message)) {
    await handleNativeDeliveredNotificationHistoryRequest(message, webViewRef);
    return;
  }

  if (isNativePushTokenRequest(message)) {
    await handleNativePushTokenRequest(message, webViewRef);
    return;
  }

  if (isNativeNotificationBadgeMessage(message)) {
    await handleNativeNotificationBadgeMessage(message);
    return;
  }

  if (isNativeFestivalNotificationSyncRequest(message)) {
    await handleNativeFestivalNotificationSyncRequest(message, webViewRef);
    return;
  }

  if (isNativeRouteReviewNotificationSyncRequest(message)) {
    await handleNativeRouteReviewNotificationSyncRequest(message, webViewRef);
    return;
  }

  if (isNativeVideoRequest(message)) {
    await handleNativeVideoRequest(message, webViewRef, handlers.activeAuthSessionId);
    return;
  }

  if (isNativeSaveImageRequest(message)) {
    await handleNativeSaveImageRequest(message, webViewRef);
    return;
  }

  if (isNativeExternalUrlRequest(message)) {
    await handleNativeExternalUrlRequest(message);
    return;
  }

  if (isNativeFetchRequest(message)) {
    await handleNativeFetchRequest(message, webViewRef);
  }
}
