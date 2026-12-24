import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Image, StyleSheet, View } from "react-native";

const wave = require("../../../assets/launch-wave.png");
// 원본의 네 구간은 같은 폭의 이차 베지어 곡선이다. 전체 진행률로 점의 높이를 구한다.
const samples = Array.from({ length: 65 }, (_, i) => i / 64);
const offsets = samples.map((ratio) => {
  const part = ratio * 4;
  const t = part % 1;
  return (Math.floor(part) % 2 ? 1 : -1) * 26 * t * (1 - t);
});

/** 준비 완료 시 마지막 물결 애니메이션이 끝난 뒤에만 화면 전환을 요청한다. 크기를 모르는 동안에는 전체 선이 밝아진다. */
export default function DownloadWave({ value, label, onFilled }: {
  value: number | null;
  label: string;
  onFilled?: (reduceMotion: boolean) => void;
}) {
  const progress = useRef(new Animated.Value(value ?? 0)).current;
  const shimmer = useRef(new Animated.Value(1)).current;
  const [width, setWidth] = useState(0);
  const [reduce, setReduce] = useState(true);
  useEffect(() => {
    let mounted = true;
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    void AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
      if (mounted) setReduce(enabled);
    }, () => {});
    return () => { mounted = false; listener.remove(); };
  }, []);
  useEffect(() => {
    if (reduce) {
      progress.setValue(value ?? 0);
      shimmer.setValue(1);
      if (value === 1 && onFilled) {
        const frame = requestAnimationFrame(() => onFilled(true));
        return () => cancelAnimationFrame(frame);
      }
      return;
    }
    const animation = value === null
      ? Animated.loop(Animated.sequence([.28, 1].map(toValue =>
          Animated.timing(shimmer, { toValue, duration: 750, useNativeDriver: true, isInteraction: false })
        )))
      : Animated.timing(progress, { toValue: value, duration: 180, useNativeDriver: false, isInteraction: false });
    animation.start(({ finished }) => {
      if (finished && value === 1) onFilled?.(false);
    });
    return () => animation.stop();
  }, [progress, reduce, shimmer, value, onFilled]);
  const x = Animated.multiply(progress, width);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label}
      accessibilityValue={value === null ? undefined : { min: 0, max: 100, now: Math.round(value * 100) }}
      onLayout={event => setWidth(event.nativeEvent.layout.width)} style={styles.track}>
      <Image source={wave} resizeMode="stretch" style={[styles.wave, { width, opacity: .23 }]} />
      {value === null ? (
        <Animated.Image source={wave} resizeMode="stretch" style={[styles.wave, { width, opacity: shimmer }]} />
      ) : (
        <>
          <Animated.View style={{ width: x, height: 22, overflow: "hidden" }}>
            <Image source={wave} resizeMode="stretch" style={{ width, height: 22 }} />
          </Animated.View>
          <Animated.View style={[styles.dot, { left: x, top: progress.interpolate({ inputRange: samples, outputRange: offsets.map(y => y + 5) }) }]} />
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  track: { height: 22, marginHorizontal: 6 },
  wave: { position: "absolute", height: 22 },
  dot: { position: "absolute", marginLeft: -6, backgroundColor: "#ffa45b", borderColor: "#10483c", borderRadius: 6, borderWidth: 2, width: 12, height: 12 },
});
