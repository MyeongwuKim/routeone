export const NATIVE_CAPABILITIES = [
  "camera.capture.v1",
  "photo.save.v1",
  ...((process.env.EXPO_OS === "ios" || process.env.EXPO_OS === "android")
    ? ["video.share.v1" as const]
    : [])
] as const;

export type NativeCapability = (typeof NATIVE_CAPABILITIES)[number];
