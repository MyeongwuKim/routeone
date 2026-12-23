import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, Text, View } from "react-native";
import { NATIVE_BRAND } from "@/constants/nativeOnboarding";

// 앱 초기 확인과 WebView 준비 사이에 화면이 다시 마운트돼도 같은 일출을 이어간다.
const duration = 1060;
let firstFrame: number | undefined;
const size = 160;
const unit = size / 110;
const elapsed = () => firstFrame === undefined ? 0 : Math.min(1, Math.max(0, (Date.now() - firstFrame) / duration));

/** 정적 스플래시와 같은 위치에서 해가 능선 뒤로 떠오르고 두 수평선이 차례로 펼쳐진다. */
export default function LaunchSymbol({ dark, language }: {
  dark: boolean;
  language: keyof typeof NATIVE_BRAND.name;
}) {
  const [ready, setReady] = useState(false);
  const sunrise = useRef(new Animated.Value(elapsed())).current;
  const range = (from: number, to: number, start = 0, end = 1) =>
    sunrise.interpolate({ inputRange: [start, end], outputRange: [from, to], extrapolate: "clamp" });
  useEffect(() => {
    if (!ready) return;
    let mounted = true;
    firstFrame ??= Date.now();
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!mounted) return;
      const progress = reduce ? 1 : elapsed();
      sunrise.setValue(progress);
      if (progress < 1) {
        Animated.timing(sunrise, {
          toValue: 1,
          duration: duration * (1 - progress),
          easing: Easing.linear,
          useNativeDriver: true,
          isInteraction: false,
        }).start();
      }
    }, () => { if (mounted) sunrise.setValue(1); });
    return () => {
      mounted = false;
      sunrise.stopAnimation();
    };
  }, [ready, sunrise]);

  return (
    <View style={styles.center}>
      <View style={{ width: size, height: size }}>
        {ready && (
          <Animated.View style={[styles.sun, { transform: [
            { translateX: range(4 * unit, 0, 0, .7) },
            { translateY: range(10 * unit, 0, 0, .7) },
          ] }]} />
        )}
        <Image
          accessibilityIgnoresInvertColors
          source={dark ? require("../../../assets/launch-ridge-dark.png") : require("../../../assets/launch-ridge-light.png")}
          style={{ position: "absolute", width: size, height: size }}
          resizeMode="stretch"
          onLoad={() => setReady(true)}
        />
        {ready && [[83, 5, 73.5], [49, 4, 83]].map(([width, height, y], i) => (
          <Animated.View key={y} style={{
            position: "absolute", backgroundColor: "#9ed0b7", borderRadius: height * unit / 2,
            width: width * unit, height: height * unit,
            left: (55.5 - width / 2) * unit, top: (y - height / 2) * unit,
            transform: [{ scaleX: range(.55, 1, .27 + i * .14, .72 + i * .14) }],
          }} />
        ))}
        {!ready && <Image source={firstFrame === undefined ? require("../../../assets/splash-icon.png") : require("../../../assets/splash-brand-icon.png")} style={styles.placeholder} />}
      </View>
      <Animated.Text style={[styles.name, { opacity: range(0, 1, .48, 1), transform: [{ translateY: range(8, 0, .48, 1) }] }]}>
        {NATIVE_BRAND.name[language]}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: "absolute", top: "50%", marginTop: -size / 2, alignItems: "center", alignSelf: "center" },
  placeholder: { position: "absolute", width: 240, height: 240, left: -40, top: -40 },
  sun: { position: "absolute", left: 43 * unit, top: 22 * unit, width: 30 * unit, height: 30 * unit, borderRadius: 15 * unit, backgroundColor: "#ffa45b" },
  name: { fontSize: 36, fontWeight: "700", color: "#fff7df", letterSpacing: -1 },
});
