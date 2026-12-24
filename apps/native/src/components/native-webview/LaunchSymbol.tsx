import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, View } from "react-native";
import { NATIVE_BRAND } from "@/constants/nativeOnboarding";

const duration = 600;
let firstFrame: number | undefined;

// WebView가 시작 화면을 다시 마운트해도 이름이 처음부터 나타나지 않게 한다.
function elapsed() {
  return firstFrame === undefined ? 0 : Math.min(1, Math.max(0, (Date.now() - firstFrame) / duration));
}

/** 시스템 스플래시의 심벌을 화면 중앙에 그대로 두고 이름만 제자리에서 표시한다. */
export default function LaunchSymbol({ language }: {
  language: keyof typeof NATIVE_BRAND.name;
}) {
  const opacity = useRef(new Animated.Value(elapsed())).current;
  useEffect(() => {
    let mounted = true;
    firstFrame ??= Date.now();
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!mounted) return;
      const progress = reduce ? 1 : elapsed();
      opacity.setValue(progress);
      if (progress < 1) {
        Animated.timing(opacity, {
          toValue: 1,
          duration: duration * (1 - progress),
          easing: Easing.linear,
          useNativeDriver: true,
          isInteraction: false,
        }).start();
      }
    }, () => { if (mounted) opacity.setValue(1); });
    return () => {
      mounted = false;
      opacity.stopAnimation();
    };
  }, [opacity]);

  return (
    <View style={styles.center}>
      <Image
        accessibilityIgnoresInvertColors
        source={require("../../../assets/splash-icon.png")}
        style={styles.icon}
        fadeDuration={0}
        resizeMode="contain"
      />
      <Animated.Text style={[styles.name, { opacity }]}>
        {NATIVE_BRAND.name[language]}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: "absolute", top: "50%", marginTop: -120, alignItems: "center", alignSelf: "center" },
  icon: { width: 240, height: 240 },
  name: { marginTop: -40, fontSize: 36, fontWeight: "700", color: "#fff7df", letterSpacing: -1 },
});
