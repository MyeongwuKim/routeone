/** 앱 시작과 언어팩 준비 중 실제 진행률을 표시한다. 값이 없을 때는 짧은 선만 밝아진다. */
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, StyleSheet, View } from "react-native";
import { NATIVE_BRAND } from "@/constants/nativeOnboarding";

type Props = {
  progress: number | null;
  label: string;
  line?: string;
  rail?: string;
};

export default function NativeProgressBar({
  progress,
  label,
  line = NATIVE_BRAND.mint,
  rail = "rgba(230,246,238,0.22)",
}: Props) {
  const value = progress === null ? null : Math.min(1, Math.max(0, progress));
  const position = useRef(new Animated.Value(value ?? 0)).current;
  const pulse = useRef(new Animated.Value(1)).current;
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let active = true;
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    });
    return () => {
      active = false;
      listener.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      if (value !== null) position.setValue(value);
      pulse.setValue(1);
      return;
    }
    const animation = value === null
      ? Animated.loop(Animated.sequence([0.35, 1].map((toValue) =>
          Animated.timing(pulse, { toValue, duration: 800, useNativeDriver: true, isInteraction: false })
        )))
      : Animated.timing(position, { toValue: value, duration: 280, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [position, pulse, reduceMotion, value]);

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={value === null ? undefined : { min: 0, max: 100, now: Math.round(value * 100) }}
      style={styles.track}
    >
      <View style={[styles.rail, { backgroundColor: rail }]} />
      {value === null ? (
        <Animated.View style={[styles.pending, { backgroundColor: line, opacity: pulse }]} />
      ) : (
        <Animated.View style={[styles.fill, {
          backgroundColor: line,
          width: position.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
        }]}>
          <View style={[styles.marker, { borderColor: line }]} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 12, marginHorizontal: 5, justifyContent: "center" },
  rail: { position: "absolute", left: -5, right: -5, height: 4, borderRadius: 2 },
  fill: { height: 4, borderRadius: 2 },
  pending: { width: "30%", alignSelf: "center", height: 4, borderRadius: 2 },
  marker: {
    position: "absolute", right: -5, top: -3, width: 10, height: 10,
    borderWidth: 2, borderRadius: 5, backgroundColor: NATIVE_BRAND.apricot,
  },
});
