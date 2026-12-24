import { WEB_BUNDLE_UPDATE_CONFIG } from "@/config/webBundleUpdateConfig";

const TRUTHY_ENV_VALUES = new Set(["1", "true", "yes", "on"]);

function readTruthyPublicEnv(name: string) {
  return TRUTHY_ENV_VALUES.has(
    process.env[name]?.trim().toLowerCase() ?? ""
  );
}

const ROUTEONE_RUNTIME_CONFIG = {
  graphqlEndpoint: "/graphql",
  routerMode: "hash",
  nativeAppVariant: WEB_BUNDLE_UPDATE_CONFIG.appVariant,
  webBundleChannel: WEB_BUNDLE_UPDATE_CONFIG.channel,
  webBundleManifestUrl: WEB_BUNDLE_UPDATE_CONFIG.manifestUrl,
  ...(WEB_BUNDLE_UPDATE_CONFIG.publicOrigin
    ? { webBundlePublicOrigin: WEB_BUNDLE_UPDATE_CONFIG.publicOrigin }
    : {}),
  devVerificationBypass:
    readTruthyPublicEnv("EXPO_PUBLIC_ROUTEONE_DEV_VERIFICATION_BYPASS") ||
    readTruthyPublicEnv("EXPO_PUBLIC_DEV_VERIFICATION_BYPASS"),
  arrivalNotificationTestMode: readTruthyPublicEnv(
    "EXPO_PUBLIC_ROUTEONE_ARRIVAL_NOTIFICATION_TEST_MODE"
  )
};

export const ROUTEONE_WEBVIEW_BRIDGE_SCRIPT = `
(function installRouteOneNativeBridge() {
  if (window.__ROUTEONE_NATIVE_BRIDGE_INSTALLED__) {
    return true;
  }

  window.__ROUTEONE_NATIVE_BRIDGE_INSTALLED__ = true;
  window.RouteOneRuntimeConfig = Object.assign({}, window.RouteOneRuntimeConfig, ${JSON.stringify(
    ROUTEONE_RUNTIME_CONFIG
  )});

  var didPostBridgeReady = false;
  var didPostRuntimeError = false;

  function getNativeAuthSessionId() {
    return typeof window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__ === "string"
      ? window.__ROUTEONE_NATIVE_AUTH_SESSION_ID__
      : "";
  }

  function postBridgeReady() {
    if (didPostBridgeReady || !window.ReactNativeWebView) {
      return;
    }

    didPostBridgeReady = true;
    window.ReactNativeWebView.postMessage(
      JSON.stringify({
        type: "routeone:native-bridge-ready",
        graphqlEndpoint: window.RouteOneRuntimeConfig.graphqlEndpoint,
        appVariant: window.RouteOneRuntimeConfig.nativeAppVariant,
        webBundleChannel: window.RouteOneRuntimeConfig.webBundleChannel,
        webBundleManifestUrl: window.RouteOneRuntimeConfig.webBundleManifestUrl,
        webBundlePublicOrigin: window.RouteOneRuntimeConfig.webBundlePublicOrigin,
        devVerificationBypass: window.RouteOneRuntimeConfig.devVerificationBypass,
        arrivalNotificationTestMode: window.RouteOneRuntimeConfig.arrivalNotificationTestMode
      })
    );
  }

  function stringifyRuntimeError(value) {
    if (!value) {
      return "Unknown web runtime error";
    }

    if (typeof value === "string") {
      return value;
    }

    if (typeof value.message === "string") {
      return value.message;
    }

    try {
      return JSON.stringify(value);
    } catch (error) {
      return String(value);
    }
  }

  function postRuntimeError(source, value) {
    if (didPostRuntimeError || !window.ReactNativeWebView) {
      return;
    }

    didPostRuntimeError = true;
    window.ReactNativeWebView.postMessage(
      JSON.stringify({
        type: "routeone:web-runtime-error",
        source: source,
        message: stringifyRuntimeError(value)
      })
    );
  }

  window.addEventListener("error", function handleRouteOneWebError(event) {
    postRuntimeError("error", event && (event.error || event.message));
  });
  window.addEventListener("unhandledrejection", function handleRouteOneWebRejection(event) {
    postRuntimeError("unhandledrejection", event && event.reason);
  });

  function lockViewportZoom() {
    var viewport = document.querySelector("meta[name='viewport']");

    if (!viewport) {
      viewport = document.createElement("meta");
      viewport.setAttribute("name", "viewport");

      if (document.head) {
        document.head.appendChild(viewport);
      }
    }

    viewport.setAttribute(
      "content",
      "width=device-width, initial-scale=1, maximum-scale=1, minimum-scale=1, user-scalable=no, viewport-fit=cover"
    );

    if (document.documentElement) {
      document.documentElement.style.touchAction = "manipulation";
    }

    if (document.body) {
      document.body.style.touchAction = "manipulation";
    }
  }

  var lastTouchEndAt = 0;

  function isNaverMapEvent(event) {
    var target = event && event.target;

    return Boolean(
      target &&
      typeof target.closest === "function" &&
      target.closest(".naver-map-root")
    );
  }

  lockViewportZoom();

  document.addEventListener("DOMContentLoaded", lockViewportZoom, { once: true });
  document.addEventListener(
    "dblclick",
    function preventDoubleClickZoom(event) {
      if (isNaverMapEvent(event)) {
        return;
      }

      event.preventDefault();
    },
    { capture: true, passive: false }
  );
  document.addEventListener(
    "gesturestart",
    function preventGestureZoom(event) {
      if (isNaverMapEvent(event)) {
        return;
      }

      event.preventDefault();
    },
    { capture: true, passive: false }
  );
  document.addEventListener(
    "touchend",
    function preventDoubleTapZoom(event) {
      if (isNaverMapEvent(event)) {
        lastTouchEndAt = 0;
        return;
      }

      var now = Date.now();

      if (now - lastTouchEndAt <= 320) {
        event.preventDefault();
      }

      lastTouchEndAt = now;
    },
    { capture: true, passive: false }
  );
  postBridgeReady();
  window.setTimeout(postBridgeReady, 250);

  var originalFetch = window.fetch.bind(window);
  var pendingRequests = Object.create(null);
  var pendingAppInfoRequests = Object.create(null);
  var pendingLocationRequests = Object.create(null);
  var pendingPhotoRequests = Object.create(null);
  var pendingPhotoUploadRequests = Object.create(null);
  var pendingRouteArrivalNotificationSyncRequests = Object.create(null);
  var routeArrivalNotificationSyncTimeoutMs = 60000;
  var pendingRouteArrivalTestLocationRequests = Object.create(null);
  var pendingDeliveredNotificationHistoryRequests = Object.create(null);
  var pendingPushTokenRequests = Object.create(null);
  var pendingFestivalNotificationSyncRequests = Object.create(null);
  var pendingRouteReviewNotificationSyncRequests = Object.create(null);
  var pendingSaveImageRequests = Object.create(null);
  var requestSeq = 0;

  function getUrl(input) {
    if (typeof input === "string") {
      return input;
    }

    if (input && typeof input.url === "string") {
      return input.url;
    }

    return "";
  }

  function getMethod(input, init) {
    if (init && init.method) {
      return init.method;
    }

    if (input && typeof input.method === "string") {
      return input.method;
    }

    return "GET";
  }

  function getBody(init) {
    if (init && typeof init.body === "string") {
      return init.body;
    }

    return undefined;
  }

  function shouldUseNativeFetch(inputUrl) {
    try {
      var url = new URL(inputUrl, window.location.href);
      return (
        url.pathname === "/graphql" ||
        url.pathname.indexOf("/tour-api/") === 0 ||
        url.pathname.indexOf("/map-direction/") === 0
      );
    } catch (error) {
      return false;
    }
  }

  function shouldOpenExternalUrl(inputUrl) {
    if (!inputUrl) {
      return false;
    }

    try {
      var url = new URL(String(inputUrl), window.location.href);

      if (
        url.protocol === "about:" ||
        url.protocol === "data:" ||
        url.protocol === "blob:" ||
        url.protocol === "javascript:"
      ) {
        return false;
      }

      if (
        url.protocol === "file:" &&
        window.location.protocol === "file:" &&
        url.pathname === window.location.pathname
      ) {
        return false;
      }

      if (url.protocol !== "http:" && url.protocol !== "https:") {
        return true;
      }

      return url.origin !== window.location.origin;
    } catch (error) {
      return false;
    }
  }

  function postOpenExternalUrl(inputUrl) {
    if (!window.ReactNativeWebView || !shouldOpenExternalUrl(inputUrl)) {
      return false;
    }

    var url = new URL(String(inputUrl), window.location.href);

    window.ReactNativeWebView.postMessage(
      JSON.stringify({
        type: "routeone:native-open-url",
        url: url.href
      })
    );

    return true;
  }

  function normalizeHeaders(headers) {
    var normalized = {};

    if (!headers) {
      return normalized;
    }

    if (typeof Headers !== "undefined" && headers instanceof Headers) {
      headers.forEach(function eachHeader(value, key) {
        normalized[key] = value;
      });
      return normalized;
    }

    if (Array.isArray(headers)) {
      headers.forEach(function eachHeader(entry) {
        if (entry && entry.length >= 2) {
          normalized[String(entry[0])] = String(entry[1]);
        }
      });
      return normalized;
    }

    Object.keys(headers).forEach(function eachHeader(key) {
      normalized[key] = String(headers[key]);
    });

    return normalized;
  }

  window.__ROUTEONE_NATIVE_APP_INFO_RESPONSE__ = function handleNativeAppInfoResponse(id, payload) {
    var handlers = pendingAppInfoRequests[id];

    if (!handlers) {
      return;
    }

    delete pendingAppInfoRequests[id];

    if (!payload || !payload.ok) {
      handlers.reject(new Error((payload && payload.error) || "Native app info failed"));
      return;
    }

    handlers.resolve({
      platform: payload.platform,
      capabilities: Array.isArray(payload.capabilities)
        ? payload.capabilities.filter(function isNativeCapability(value) {
            return typeof value === "string";
          })
        : [],
      appVersion: payload.appVersion,
      buildNumber: payload.buildNumber,
      runtimeVersion: payload.runtimeVersion,
      osVersion: payload.osVersion,
      bundleIdentifier: payload.bundleIdentifier,
      webBundleVersion: payload.webBundleVersion,
      webBundleKind: payload.webBundleKind,
      webBundleChannel: payload.webBundleChannel,
      appVariant: payload.appVariant,
      locationPermissionStatus: payload.locationPermissionStatus,
      locationAccuracy: payload.locationAccuracy,
      notificationPermissionStatus: payload.notificationPermissionStatus,
      cameraPermissionStatus: payload.cameraPermissionStatus,
      photoLibraryPermissionStatus: payload.photoLibraryPermissionStatus
    });
  };

  window.__ROUTEONE_NATIVE_FETCH_RESPONSE__ = function handleNativeFetchResponse(id, payload) {
    var handlers = pendingRequests[id];

    if (!handlers) {
      return;
    }

    delete pendingRequests[id];

    if (!payload || !payload.ok) {
      handlers.reject(new TypeError((payload && payload.error) || "Native fetch failed"));
      return;
    }

    handlers.resolve(
      new Response(payload.body, {
        status: payload.status,
        statusText: payload.statusText,
        headers: payload.headers
      })
    );
  };

  window.__ROUTEONE_NATIVE_LOCATION_RESPONSE__ = function handleNativeLocationResponse(id, payload) {
    var handlers = pendingLocationRequests[id];

    if (!handlers) {
      return;
    }

    delete pendingLocationRequests[id];

    if (!payload || !payload.ok) {
      handlers.reject(new Error((payload && payload.error) || "Native location failed"));
      return;
    }

    handlers.resolve({
      lat: payload.lat,
      lng: payload.lng,
      accuracyMeters: payload.accuracyMeters,
      timestamp: payload.timestamp
    });
  };

  window.__ROUTEONE_NATIVE_PHOTO_RESPONSE__ = function handleNativePhotoResponse(id, payload) {
    var handlers = pendingPhotoRequests[id];

    if (!handlers) {
      return;
    }

    delete pendingPhotoRequests[id];

    if (!payload || !payload.ok) {
      handlers.reject(new Error((payload && payload.error) || "Native photo failed"));
      return;
    }

    handlers.resolve({
      uri: payload.uri,
      dataUrl: payload.dataUrl,
      width: payload.width,
      height: payload.height,
      uploadedImageId: payload.uploadedImageId,
      uploadedImageUrl: payload.uploadedImageUrl
    });
  };

  window.__ROUTEONE_NATIVE_PHOTO_UPLOAD_RESPONSE__ = function handleNativePhotoUploadResponse(id, payload) {
    var handlers = pendingPhotoUploadRequests[id];

    if (!handlers) {
      return;
    }

    delete pendingPhotoUploadRequests[id];

    if (!payload || !payload.ok) {
      handlers.reject(new Error((payload && payload.error) || "Native photo upload failed"));
      return;
    }

    handlers.resolve({
      uploadedImageId: payload.uploadedImageId,
      uploadedImageUrl: payload.uploadedImageUrl
    });
  };

  window.__ROUTEONE_NATIVE_ROUTE_ARRIVAL_NOTIFICATIONS_PROGRESS__ = function handleNativeRouteArrivalNotificationsProgress(id, stage) {
    var handlers = pendingRouteArrivalNotificationSyncRequests[id];
    if (!handlers || typeof handlers.onProgress !== "function") return;
    if (stage !== "queued" && stage !== "registering" && stage !== "locating") return;
    try {
      handlers.onProgress(stage);
    } catch (_) {
      // 화면의 진행 표시 오류가 알림 등록 요청을 중단하지 않도록 한다.
    }
  };

  window.__ROUTEONE_NATIVE_ROUTE_ARRIVAL_NOTIFICATIONS_SYNC_RESPONSE__ = function handleNativeRouteArrivalNotificationsSyncResponse(id, payload) {
    var handlers = pendingRouteArrivalNotificationSyncRequests[id];

    if (!handlers) {
      return;
    }

    window.clearTimeout(handlers.timeoutId);
    delete pendingRouteArrivalNotificationSyncRequests[id];

    if (!payload || !payload.ok) {
      handlers.reject(new Error((payload && payload.error) || "Native route arrival notification sync failed"));
      return;
    }

    handlers.resolve({
      activeCount: payload.activeCount,
      pendingCount: payload.pendingCount,
      registrationStatus: payload.registrationStatus,
      backgroundLocationStatus: payload.backgroundLocationStatus,
      notificationStatus: payload.notificationStatus
    });
  };

  window.__ROUTEONE_NATIVE_ROUTE_ARRIVAL_TEST_LOCATION_RESPONSE__ = function handleNativeRouteArrivalTestLocationResponse(id, payload) {
    var handlers = pendingRouteArrivalTestLocationRequests[id];

    if (!handlers) {
      return;
    }

    delete pendingRouteArrivalTestLocationRequests[id];

    if (!payload || !payload.ok) {
      handlers.reject(new Error((payload && payload.error) || "Native route arrival location test failed"));
      return;
    }

    handlers.resolve({
      active: payload.active,
      stopId: payload.stopId,
      lat: payload.lat,
      lng: payload.lng,
      distanceMeters: payload.distanceMeters,
      withinRadius: payload.withinRadius,
      notificationScheduled: payload.notificationScheduled,
      backgroundNotificationStatus: payload.backgroundNotificationStatus
    });
  };

  window.__ROUTEONE_NATIVE_DELIVERED_NOTIFICATION_HISTORY_RESPONSE__ = function handleNativeDeliveredNotificationHistoryResponse(id, payload) {
    var handlers = pendingDeliveredNotificationHistoryRequests[id];

    if (!handlers) {
      return;
    }

    delete pendingDeliveredNotificationHistoryRequests[id];

    if (!payload || !payload.ok) {
      handlers.reject(new Error((payload && payload.error) || "Native delivered notification history lookup failed"));
      return;
    }

    handlers.resolve(payload.notifications || []);
  };

  window.__ROUTEONE_NATIVE_PUSH_TOKEN_RESPONSE__ = function handleNativePushTokenResponse(id, payload) {
    var handlers = pendingPushTokenRequests[id];

    if (!handlers) {
      return;
    }

    delete pendingPushTokenRequests[id];

    if (!payload || !payload.ok) {
      handlers.reject(new Error((payload && payload.error) || "Native push token lookup failed"));
      return;
    }

    handlers.resolve({
      expoPushToken: payload.expoPushToken,
      platform: payload.platform,
      appVariant: payload.appVariant,
      permissionStatus: payload.permissionStatus,
      reason: payload.reason
    });
  };

  window.__ROUTEONE_NATIVE_FESTIVAL_NOTIFICATIONS_SYNC_RESPONSE__ = function handleNativeFestivalNotificationsSyncResponse(id, payload) {
    var handlers = pendingFestivalNotificationSyncRequests[id];

    if (!handlers) {
      return;
    }

    delete pendingFestivalNotificationSyncRequests[id];

    if (!payload || !payload.ok) {
      handlers.reject(new Error((payload && payload.error) || "Native festival notification sync failed"));
      return;
    }

    handlers.resolve({
      scheduledCount: payload.scheduledCount,
      notificationStatus: payload.notificationStatus
    });
  };

  window.__ROUTEONE_NATIVE_ROUTE_REVIEW_NOTIFICATIONS_SYNC_RESPONSE__ = function handleNativeRouteReviewNotificationsSyncResponse(id, payload) {
    var handlers = pendingRouteReviewNotificationSyncRequests[id];

    if (!handlers) {
      return;
    }

    delete pendingRouteReviewNotificationSyncRequests[id];

    if (!payload || !payload.ok) {
      handlers.reject(new Error((payload && payload.error) || "Native route review notification sync failed"));
      return;
    }

    handlers.resolve({
      scheduledCount: payload.scheduledCount,
      notificationStatus: payload.notificationStatus
    });
  };

  window.__ROUTEONE_NATIVE_SAVE_IMAGE_RESPONSE__ = function handleNativeSaveImageResponse(id, payload) {
    var handlers = pendingSaveImageRequests[id];

    if (!handlers) {
      return;
    }

    delete pendingSaveImageRequests[id];

    if (!payload || !payload.ok) {
      handlers.reject(new Error((payload && payload.error) || "Native image save failed"));
      return;
    }

    handlers.resolve({
      shared: payload.shared,
      uri: payload.uri
    });
  };

  window.RouteOneNative = Object.assign({}, window.RouteOneNative, {
    getAppInfo: function getAppInfo() {
      if (!window.ReactNativeWebView) {
        return Promise.reject(new Error("Native bridge is not available"));
      }

      var requestId = "native-app-info-" + Date.now() + "-" + requestSeq++;

      return new Promise(function routeOneNativeAppInfo(resolve, reject) {
        pendingAppInfoRequests[requestId] = { resolve: resolve, reject: reject };

        window.ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "routeone:native-app-info",
            id: requestId
          })
        );
      });
    },
    getCurrentPosition: function getCurrentPosition(options) {
      if (!window.ReactNativeWebView) {
        return Promise.reject(new Error("Native bridge is not available"));
      }

      var requestId = "native-location-" + Date.now() + "-" + requestSeq++;

      return new Promise(function routeOneNativeLocation(resolve, reject) {
        pendingLocationRequests[requestId] = { resolve: resolve, reject: reject };

        window.ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "routeone:native-location-current",
            id: requestId,
            useRealPosition: Boolean(options && options.useRealPosition),
            forceRefresh: Boolean(options && options.forceRefresh)
          })
        );
      });
    },
    takeVisitPhoto: function takeVisitPhoto(options) {
      if (!window.ReactNativeWebView) {
        return Promise.reject(new Error("Native bridge is not available"));
      }

      var requestId = "native-photo-" + Date.now() + "-" + requestSeq++;
      var uploadTarget = options && options.uploadTarget ? options.uploadTarget : null;
      var source = options && options.source === "library" ? "library" : "camera";

      return new Promise(function routeOneNativePhoto(resolve, reject) {
        pendingPhotoRequests[requestId] = { resolve: resolve, reject: reject };

        window.ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "routeone:native-visit-photo",
            id: requestId,
            source: source,
            uploadTarget: uploadTarget
          })
        );
      });
    },
    uploadVisitPhoto: function uploadVisitPhoto(options) {
      if (!window.ReactNativeWebView) {
        return Promise.reject(new Error("Native bridge is not available"));
      }

      var requestId = "native-photo-upload-" + Date.now() + "-" + requestSeq++;
      var photoUri = options && options.photoUri ? options.photoUri : "";
      var uploadTarget = options && options.uploadTarget ? options.uploadTarget : null;

      return new Promise(function routeOneNativePhotoUpload(resolve, reject) {
        pendingPhotoUploadRequests[requestId] = { resolve: resolve, reject: reject };

        window.ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "routeone:native-visit-photo-upload",
            id: requestId,
            photoUri: photoUri,
            uploadTarget: uploadTarget
          })
        );
      });
    },
    syncRouteArrivalNotifications: function syncRouteArrivalNotifications(options) {
      if (!window.ReactNativeWebView) {
        return Promise.reject(new Error("Native bridge is not available"));
      }

      var requestId = "native-route-arrival-notifications-" + Date.now() + "-" + requestSeq++;
      var places = options && Array.isArray(options.places) ? options.places : [];
      var radiusMeters = options && typeof options.radiusMeters === "number" ? options.radiusMeters : null;
      var language = options && options.language === "en" ? "en" : "ko";
      var checkCurrentPosition = !options || options.checkCurrentPosition !== false;
      var waitForCurrentPosition = Boolean(options && options.waitForCurrentPosition);
      var requestPermissions = !options || options.requestPermissions !== false;

      return new Promise(function routeOneNativeRouteArrivalNotifications(resolve, reject) {
        var timeoutId = window.setTimeout(function handleRouteArrivalNotificationSyncTimeout() {
          var handlers = pendingRouteArrivalNotificationSyncRequests[requestId];

          if (!handlers) {
            return;
          }

          delete pendingRouteArrivalNotificationSyncRequests[requestId];
          handlers.reject(new Error(
            language === "en"
              ? "The device did not respond while registering the place arrival alert."
              : "기기가 장소 도착 알림 등록 요청에 응답하지 않았어요."
          ));
        }, routeArrivalNotificationSyncTimeoutMs);

        pendingRouteArrivalNotificationSyncRequests[requestId] = {
          resolve: resolve,
          reject: reject,
          timeoutId: timeoutId,
          onProgress: options && options.onProgress
        };

        window.ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "routeone:native-route-arrival-notifications-sync",
            id: requestId,
            sessionId: getNativeAuthSessionId(),
            places: places,
            radiusMeters: radiusMeters,
            language: language,
            checkCurrentPosition: checkCurrentPosition,
            waitForCurrentPosition: waitForCurrentPosition,
            requestPermissions: requestPermissions
          })
        );
      });
    },
    setRouteArrivalTestLocation: function setRouteArrivalTestLocation(options) {
      if (!window.ReactNativeWebView) {
        return Promise.reject(new Error("Native bridge is not available"));
      }

      var requestId = "native-route-arrival-test-location-" + Date.now() + "-" + requestSeq++;
      var place = options && options.place ? options.place : null;
      var position = options && options.position ? options.position : null;
      var language = options && options.language === "en" ? "en" : "ko";

      return new Promise(function routeOneNativeRouteArrivalTestLocation(resolve, reject) {
        pendingRouteArrivalTestLocationRequests[requestId] = { resolve: resolve, reject: reject };

        window.ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "routeone:native-route-arrival-test-location",
            id: requestId,
            place: place,
            position: position,
            language: language
          })
        );
      });
    },
    getDeliveredNotifications: function getDeliveredNotifications(options) {
      if (!window.ReactNativeWebView) {
        return Promise.reject(new Error("Native bridge is not available"));
      }

      var requestId = "native-delivered-notification-history-" + Date.now() + "-" + requestSeq++;
      var acknowledgedIds = options && Array.isArray(options.acknowledgedIds) ? options.acknowledgedIds : [];

      return new Promise(function routeOneNativeDeliveredNotificationHistory(resolve, reject) {
        pendingDeliveredNotificationHistoryRequests[requestId] = { resolve: resolve, reject: reject };

        window.ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "routeone:native-delivered-notification-history",
            id: requestId,
            acknowledgedIds: acknowledgedIds
          })
        );
      });
    },
    setBadgeCount: function setBadgeCount(count) {
      if (!window.ReactNativeWebView || !Number.isSafeInteger(count) || count < 0) {
        return false;
      }

      window.ReactNativeWebView.postMessage(
        JSON.stringify({
          type: "routeone:native-notification-badge",
          sessionId: getNativeAuthSessionId(),
          count: count
        })
      );
      return true;
    },
    getPushToken: function getPushToken(options) {
      if (!window.ReactNativeWebView) {
        return Promise.reject(new Error("Native bridge is not available"));
      }

      var requestId = "native-push-token-" + Date.now() + "-" + requestSeq++;
      var requestPermission = Boolean(options && options.requestPermission);

      return new Promise(function routeOneNativePushToken(resolve, reject) {
        pendingPushTokenRequests[requestId] = { resolve: resolve, reject: reject };

        window.ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "routeone:native-push-token",
            id: requestId,
            requestPermission: requestPermission
          })
        );
      });
    },
    syncFestivalNotifications: function syncFestivalNotifications(options) {
      if (!window.ReactNativeWebView) {
        return Promise.reject(new Error("Native bridge is not available"));
      }

      var requestId = "native-festival-notifications-" + Date.now() + "-" + requestSeq++;
      var notifications = options && Array.isArray(options.notifications) ? options.notifications : [];

      return new Promise(function routeOneNativeFestivalNotifications(resolve, reject) {
        pendingFestivalNotificationSyncRequests[requestId] = { resolve: resolve, reject: reject };

        window.ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "routeone:native-festival-notifications-sync",
            id: requestId,
            notifications: notifications
          })
        );
      });
    },
    syncRouteReviewNotifications: function syncRouteReviewNotifications(options) {
      if (!window.ReactNativeWebView) {
        return Promise.reject(new Error("Native bridge is not available"));
      }

      var requestId = "native-route-review-notifications-" + Date.now() + "-" + requestSeq++;
      var notifications = options && Array.isArray(options.notifications) ? options.notifications : [];

      return new Promise(function routeOneNativeRouteReviewNotifications(resolve, reject) {
        pendingRouteReviewNotificationSyncRequests[requestId] = { resolve: resolve, reject: reject };

        window.ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "routeone:native-route-review-notifications-sync",
            id: requestId,
            notifications: notifications
          })
        );
      });
    },
    videoChunksV1: ${process.env.EXPO_OS === "ios" || process.env.EXPO_OS === "android"},
    saveImage: function saveImage(options) {
      if (!window.ReactNativeWebView) {
        return Promise.reject(new Error("Native bridge is not available"));
      }

      var requestId = "native-save-image-" + Date.now() + "-" + requestSeq++;
      var dataUrl = options && options.dataUrl ? options.dataUrl : "";
      var fileName = options && options.fileName ? options.fileName : "routeone-card.png";
      var title = options && options.title ? options.title : null;

      return new Promise(function routeOneNativeSaveImage(resolve, reject) {
        pendingSaveImageRequests[requestId] = { resolve: resolve, reject: reject };

        window.ReactNativeWebView.postMessage(
          JSON.stringify({
            type: "routeone:native-save-image",
            id: requestId,
            dataUrl: dataUrl,
            fileName: fileName,
            title: title
          })
        );
      });
    },
    openExternalUrl: function openExternalUrl(url) {
      return postOpenExternalUrl(url);
    }
  });

  var originalWindowOpen = window.open ? window.open.bind(window) : null;
  window.open = function routeOneWindowOpen(url, target, features) {
    if (postOpenExternalUrl(url)) {
      return null;
    }

    if (originalWindowOpen) {
      return originalWindowOpen(url, target, features);
    }

    return null;
  };

  window.fetch = function routeOneFetch(input, init) {
    var inputUrl = getUrl(input);

    if (!inputUrl || !shouldUseNativeFetch(inputUrl) || !window.ReactNativeWebView) {
      return originalFetch(input, init);
    }

    var requestInit = init || {};
    var requestId = "native-fetch-" + Date.now() + "-" + requestSeq++;

    return new Promise(function routeOneNativeFetch(resolve, reject) {
      pendingRequests[requestId] = { resolve: resolve, reject: reject };

      window.ReactNativeWebView.postMessage(
        JSON.stringify({
          type: "routeone:native-fetch",
          id: requestId,
          url: inputUrl,
          init: {
            method: getMethod(input, requestInit),
            headers: normalizeHeaders(requestInit.headers),
            body: getBody(requestInit)
          }
        })
      );
    });
  };

  return true;
})();
`;
