/** 앱 시작과 웹 번들 준비 과정에서 시스템 시작 화면과 같은 크기의 심벌과 진행 상태를 표시한다. */
import DownloadWave from "./DownloadWave";
import LaunchSymbol from "./LaunchSymbol";
import {
  StyleSheet,
  Text,
  useColorScheme,
  View
} from "react-native";
import { NATIVE_BRAND } from "@/constants/nativeOnboarding";

type RouteOneLaunchScreenProps = {
  language: keyof typeof NATIVE_BRAND.name;
  progress: number;
  message: string;
  showProgress?: boolean;
  showMessage?: boolean;
  indeterminate?: boolean;
};


export default function RouteOneLaunchScreen({
  language,
  progress,
  message,
  showProgress = true,
  indeterminate = false,
  showMessage = false
}: RouteOneLaunchScreenProps) {
  const colorScheme = useColorScheme();
  const backgroundColor = colorScheme === "dark"
    ? NATIVE_BRAND.darkBackground
    : NATIVE_BRAND.background;
  const normalizedProgress = Math.max(0, Math.min(1, progress));
  return (
    <View style={[styles.screen, { backgroundColor }]}>
      <LaunchSymbol dark={colorScheme === "dark"} language={language} />
      {showProgress || showMessage ? (
        <View style={styles.progressArea}>
          {showProgress && <DownloadWave label={message} value={indeterminate ? null : normalizedProgress} />}
          <View style={styles.progressCaption}>
            <Text
              numberOfLines={1}
              style={styles.message}
            >
              {message}
            </Text>
            {showProgress && !indeterminate && (
              <Text style={styles.percentage}>
                {Math.round(normalizedProgress * 100)}%
              </Text>
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 28
  },
  progressArea: {
    position: "absolute",
    bottom: 54,
    alignSelf: "center",
    width: "100%",
    maxWidth: 320
  },
  progressCaption: {
    minHeight: 22,
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  message: {
    flex: 1,
    color: "rgba(230, 246, 238, 0.8)",
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 0
  },
  percentage: {
    minWidth: 34,
    color: NATIVE_BRAND.apricot,
    fontSize: 12,
    fontWeight: "800",
    textAlign: "right",
    letterSpacing: 0
  }
});
