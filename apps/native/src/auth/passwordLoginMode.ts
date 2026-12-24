export type LoginScreen = "providers" | "password";

/** 입력 화면에서는 로그인 방식 선택으로 돌아가고 선택 화면에서만 모달을 닫는다. */
export function previousLoginScreen(screen: LoginScreen | null) {
  return screen === "password" ? "providers" : null;
}
