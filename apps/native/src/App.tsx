/**
 * 용도:
 * 앱 업데이트와 초기 권한 설정을 거쳐 WebView를 표시하고
 * 웹에서 요청한 로그인을 네이티브 화면으로 연결하는 앱 진입점이다.
 *
 * 구조:
 * 부팅 단계 화면, 항상 유지되는 WebView, 필요할 때만 여는 로그인 모달로 구성되어 있다.
 */
import {
  BackHandler,
  Modal,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  useColorScheme,
  View
} from "react-native";
import { useCallback, useEffect, useState } from "react";
import NativeLoginStep from "./components/native-onboarding/NativeLoginStep";
import NativeOnboardingStep, {
  useNativeOnboardingTheme
} from "./components/native-onboarding/NativeOnboardingStep";
import NativeForceUpdateScreen from "./components/native-update/NativeForceUpdateScreen";
import NativeWebViewScreen from "./components/native-webview/NativeWebViewScreen";
import RouteOneLaunchScreen from "./components/native-webview/RouteOneLaunchScreen";
import { useNativeBoot } from "./boot/useNativeBoot";
import { useNativeLogin } from "./auth/useNativeLogin";
import { previousLoginScreen, type LoginScreen } from "./auth/passwordLoginMode";
import { useNativeUpdate } from "./nativeUpdate/useNativeUpdate";
import { NATIVE_BRAND, ONBOARDING_TEXT } from "@/constants/nativeOnboarding";

export default function App() {
  const colorScheme = useColorScheme();
  const brandBackgroundColor =
    colorScheme === "dark" ? NATIVE_BRAND.darkBackground : NATIVE_BRAND.background;
  const onboardingTheme = useNativeOnboardingTheme();
  const {
    appLanguage,
    englishLanguagePack,
    languageDownload,
    languageDownloadFailed,
    bootProgressStage,
    bootStep,
    completeNativeLogin,
    handleNativeAuthSessionChange,
    isAuthSessionExpired,
    isRequestingLocationPermission,
    isRequestingNotificationPermission,
    nativeAuthExpiresAt,
    nativeAuthRole,
    nativeAuthSessionId,
    nativeAuthToken,
    requestLocationPermission,
    requestNotificationPermission,
    selectAppLanguage,
    updateAppLanguage,
  } = useNativeBoot();
  // 모달 표시 여부와 내용을 한 상태로 관리해 재진입할 때는 항상 로그인 방식부터 고른다.
  const [loginScreen, setLoginScreen] = useState<LoginScreen | null>(null);
  const isNativeLoginVisible = loginScreen !== null;
  const handleNativeLoginComplete = useCallback(
    async (payload: Parameters<typeof completeNativeLogin>[0]) => {
      setLoginScreen(null);

      try {
        await completeNativeLogin(payload);
      } catch (error) {
        setLoginScreen(loginScreen);
        throw error;
      }
    },
    [completeNativeLogin, loginScreen]
  );
  const nativeLogin = useNativeLogin({
    onComplete: handleNativeLoginComplete
  });
  // 입력 화면을 벗어나면 비밀번호를 지운다.
  const { setPassword } = nativeLogin;
  useEffect(() => {
    if (loginScreen !== "password") setPassword("");
  }, [loginScreen, setPassword]);
  // 진행 중인 인증이 끝나기 전에 화면만 닫혀 뒤늦게 계정이 바뀌는 일을 막는다.
  const goBackFromLogin = useCallback(() => {
    if (!nativeLogin.activeProvider) setLoginScreen(previousLoginScreen);
  }, [nativeLogin.activeProvider]);
  const nativeUpdate = useNativeUpdate();
  const text = ONBOARDING_TEXT[appLanguage];

  useEffect(() => {
    if (!isNativeLoginVisible) {
      return;
    }

    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        goBackFromLogin();
        return true;
      }
    );

    return () => subscription.remove();
  }, [goBackFromLogin, isNativeLoginVisible]);

  if (nativeUpdate.status === "checking") {
    return (
      <View
        style={[
          styles.launchContainer,
          { backgroundColor: brandBackgroundColor }
        ]}
      >
        <StatusBar
          barStyle="light-content"
          backgroundColor={brandBackgroundColor}
        />
        <RouteOneLaunchScreen
          language={appLanguage}
          message={text.launchCheckingUpdate}
          progress={0.08}
          showProgress={false}
        />
      </View>
    );
  }

  if (nativeUpdate.status === "required" && nativeUpdate.requirement) {
    return (
      <NativeForceUpdateScreen
        isRefreshing={nativeUpdate.isRefreshing}
        language={appLanguage}
        onRefresh={() => nativeUpdate.checkForNativeUpdate()}
        requirement={nativeUpdate.requirement}
      />
    );
  }

  if (bootStep === "checking") {
    return (
      <View
        style={[
          styles.launchContainer,
          { backgroundColor: brandBackgroundColor }
        ]}
      >
        <StatusBar
          barStyle="light-content"
          backgroundColor={brandBackgroundColor}
        />
        <RouteOneLaunchScreen
          language={appLanguage}
          message={
            bootProgressStage === "location"
              ? text.launchPreparingLocation
              : text.launchCheckingStorage
          }
          progress={bootProgressStage === "location" ? 0.28 : 0.16}
          showProgress={false}
          showMessage={bootProgressStage === "location"}
        />
      </View>
    );
  }

  if (bootStep === "language") {
    return (
      <SafeAreaView
        style={[
          styles.container,
          { backgroundColor: onboardingTheme.background }
        ]}
      >
        <StatusBar
          barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
          backgroundColor={onboardingTheme.background}
        />
        <NativeOnboardingStep
          description={languageDownload
            ? "다운로드가 끝나면 영어로 시작할 수 있어요.\nMasil will continue when the download is complete."
            : languageDownloadFailed
              ? "영어를 불러오지 못했어요. 다시 시도하거나 한국어로 시작할 수 있어요.\nTry again or continue in Korean."
              : "마실에서 사용할 언어를 선택해 주세요.\nChoose the language to use in Masil."}
          progress={languageDownload?.progress}
          primaryAction={{
            label: languageDownloadFailed ? "다시 시도 / Retry" : "English",
            disabled: Boolean(languageDownload),
            onPress: () => {
              void selectAppLanguage("en");
            },
            variant: "primary"
          }}
          secondaryAction={{
            label: "한국어",
            disabled: Boolean(languageDownload),
            onPress: () => {
              void selectAppLanguage("ko");
            },
            variant: "secondary"
          }}
          title={languageDownload ? "영어 언어팩 다운로드" : "사용 언어 / Language"}
        />
      </SafeAreaView>
    );
  }

  if (bootStep === "location") {
    return (
      <SafeAreaView
        style={[
          styles.container,
          { backgroundColor: onboardingTheme.background }
        ]}
      >
        <StatusBar
          barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
          backgroundColor={onboardingTheme.background}
        />
        <NativeOnboardingStep
          description={text.locationDescription}
          primaryAction={{
            disabled: isRequestingLocationPermission,
            label: text.requestPermission,
            loadingLabel: text.checking,
            onPress: () => {
              void requestLocationPermission();
            },
            variant: "primary"
          }}
          title={text.locationTitle}
        />
      </SafeAreaView>
    );
  }

  if (bootStep === "notification") {
    return (
      <SafeAreaView
        style={[
          styles.container,
          { backgroundColor: onboardingTheme.background }
        ]}
      >
        <StatusBar
          barStyle={colorScheme === "dark" ? "light-content" : "dark-content"}
          backgroundColor={onboardingTheme.background}
        />
        <NativeOnboardingStep
          description={text.notificationDescription}
          primaryAction={{
            disabled: isRequestingNotificationPermission,
            label: text.requestPermission,
            loadingLabel: text.checking,
            onPress: () => {
              void requestNotificationPermission();
            },
            variant: "primary"
          }}
          title={text.notificationTitle}
        />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      <NativeWebViewScreen
        appLanguage={appLanguage}
        englishLanguagePack={englishLanguagePack}
        nativeAuthExpiresAt={nativeAuthExpiresAt}
        nativeAuthRole={nativeAuthRole}
        nativeAuthSessionId={nativeAuthSessionId}
        nativeAuthToken={nativeAuthToken}
        isAuthSessionPreparing={nativeLogin.isPreparingSession}
        onAppLanguageChange={updateAppLanguage}
        onAuthSessionChange={handleNativeAuthSessionChange}
        onLoginRequest={() => {
          if (!nativeAuthToken) {
            setLoginScreen("providers");
          }
        }}
      />
      <Modal
        animationType="slide"
        onRequestClose={goBackFromLogin}
        presentationStyle="fullScreen"
        visible={isNativeLoginVisible}
      >
        <SafeAreaView
          style={[styles.container, { backgroundColor: brandBackgroundColor }]}
        >
          <StatusBar
            barStyle="light-content"
            backgroundColor={brandBackgroundColor}
          />
          <NativeLoginStep
            accountId={nativeLogin.accountId}
            activeProvider={nativeLogin.activeProvider}
            appleAvailable={nativeLogin.appleAvailable}
            errorMessage={nativeLogin.errorMessage}
            language={appLanguage}
            onAppleLogin={() => {
              void nativeLogin.handleAppleLogin();
            }}
            onBack={goBackFromLogin}
            screen={loginScreen ?? "providers"}
            onSelectPassword={() => setLoginScreen("password")}
            onChangeAccountId={nativeLogin.setAccountId}
            onChangePassword={nativeLogin.setPassword}
            onDismissError={nativeLogin.dismissError}
            onGoogleLogin={() => {
              void nativeLogin.handleGoogleLogin();
            }}
            onPasswordLogin={() => {
              void nativeLogin.handlePasswordLogin();
            }}
            password={nativeLogin.password}
            toastMessage={isAuthSessionExpired ? text.sessionExpired : null}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  launchContainer: {
    flex: 1
  },
  container: {
    flex: 1,
    backgroundColor: "#ffffff"
  }
});
