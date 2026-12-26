# 계정과 앱 공통 기능

## 인증과 내 정보

- `apps/web/src/router/AppRouter.tsx`의 `RequireAuth`가 `/my-route`, 언어 선택을 제외한 `/me` 하위 화면, `/notifications`를 감싼다. 비로그인 상태는 `apps/web/src/components/auth/LoginRequiredCard.tsx`로 안내한다. `/home/language`, `/me/language`, `/shared-route` 진입은 공개다. 언어 선택 화면의 복귀 경로는 URL로 구분한다. `/me/language`에서는 마이로 돌아간다. 홈에서 열면 기존 검색 조건을 유지해 홈으로 돌아간다. API 권한은 UI와 별도로 `apps/api/src/context.ts` 및 각 resolver에서 확인한다.
- 웹 로그인과 세션은 `apps/web/src/pages/LoginPage.tsx`, `apps/web/src/api/authApi.ts`, `apps/web/src/lib/authSession.ts`, `apps/web/src/stores/authUserStore.ts`에서 찾는다. 네이티브 로그인과 WebView 토큰 전달은 `apps/native/src/auth/`와 `apps/native/src/webview/bridge/authTokenBridge.ts`에서 확인한다. 세션 갱신이나 로그아웃을 바꾸면 이전 요청이 늦게 끝나 새 계정 상태를 덮지 않는지 확인한다.
- 네이티브 로그인은 `App.tsx`가 화면 단계를 관리한다. `NativeLoginStep.tsx`에서 Google·Apple 또는 아이디 로그인을 선택한다. 개발 앱과 운영 앱 모두 ‘아이디로 로그인’을 누르면 별도 화면에서 아이디와 비밀번호만 받는다. 입력 화면에서 뒤로 가면 비밀번호를 지우고 방식 선택으로 돌아간다. 선택 화면에서 뒤로 가면 모달이 닫힌다. 인증 중에는 두 화면 모두 뒤로가기를 막는다. 이 변경은 네이티브 빌드에 포함해야 한다.
- 일반 계정은 마지막 로그인 세션만 서버 인증을 통과한다. `user.resolver.ts`의 비밀번호·네이티브 OAuth 로그인은 `User.activeSessionId`를 교체하고 기존 서버 푸시 등록을 같은 트랜잭션에서 비활성화한다. 토큰의 `sessionId`를 `context.ts`에서 사용자 저장값과 비교하며, 자동 갱신은 같은 식별자를 유지해 이전 기기가 갱신으로 세션을 되살리지 못한다. 이 값은 네이티브 WebView 메시지를 구분하는 로컬 `sessionId`와 별개다. 식별자가 없는 이전 토큰은 재로그인이 필요하다.
- `openapi` 심사 계정과 `routeonekim` Google 운영자 계정은 저장된 역할과 계정 정보가 모두 일치할 때만 동시 로그인을 허용한다. 로그인마다 서명된 `parallelLoginId`를 발급하고 갱신할 때 유지한다. 기존 기기의 푸시 등록은 보존하며 로그아웃 시 해당 기기의 등록을 해제한다. 두 계정도 서버의 `activeSessionId`가 바뀌면 기존 토큰이 모두 무효가 된다.
- 종료된 토큰으로 요청하면 `AuthSessionError`가 HTTP 401과 `UNAUTHENTICATED`를 반환한다. `graphqlClient.ts`는 요청 당시 토큰이 여전히 현재 토큰일 때만 로컬 세션을 종료하고 네이티브에 전달한다. `AppRouter.tsx`의 `AuthSessionTracker`는 인증 변경 이벤트에서 사용자·조회 캐시·진행 journal을 비우고 일정 초안은 유지한다. 서버 인증은 새 로그인 이후부터 거절되며, 이전 기기의 화면과 로컬 알림 정리는 다음 서버 요청에서 이를 확인한 뒤 실행된다. 이미 서버에 접수된 요청 자체를 취소하지는 않는다. 로그인 요청은 이전 토큰 없이 전송해 종료된 세션에 막히지 않는다.
- `apps/api/tests/authSingleSession.test.mjs`에서 로그인·갱신·동일 시각 발급·네이티브 OAuth·기존 토큰·푸시 정리 실패와 실제 HTTP 인증 응답을 확인한다. 웹의 `graphqlClient.test.mjs`·`authSession.test.mjs`, 네이티브의 `authTokenBridge.test.cjs`·`nativeSessionCleanup.test.cjs`에서 늦은 인증 거절과 세션·알림 정리를 확인한다.
- `apps/web/src/lib/authToken.ts`의 `createAuthSessionRequest`는 요청 시점의 토큰과 세션 변경 세대를 함께 검사한다. 같은 토큰으로 다시 로그인하거나 네이티브의 인증 변경 이벤트·다른 탭의 토큰 변경을 받아도 이전 요청을 구분한다. 현재 방문·사진 저장 흐름이 이 검사를 사용하며, 다른 요청 전체에 자동 적용되는 것은 아니다.
- `apps/web/src/pages/MyInfoPage.tsx`는 내 정보 메뉴의 진입점이다. 계정 화면과 로그아웃은 `apps/web/src/pages/MyAccountPage.tsx`, 서버 사용자 처리는 `apps/api/src/modules/user/user.resolver.ts`, 탈퇴 데이터 정리는 `apps/api/src/modules/user/userAccount.service.ts`를 먼저 본다. 기본 지역은 `apps/web/src/pages/ServiceAreaSettingsPage.tsx`와 `apps/web/src/stores/serviceAreaStore.ts`, 루트 기록과 찜은 [일정과 루트](route-flows.md)에 있다.
- 계정 전환을 바꿀 때는 웹 캐시, 로컬 토큰, 진행 중인 루트 상태, 네이티브 알림·푸시 등록의 정리를 같이 확인한다. 지역 설정을 바꾸면 저장된 기본 지역과 지도에서 현재 탐색 중인 지역을 구분한다. 기본 지역 변경과 축제 알림 연동은 `apps/web/src/features/service-area/`와 `apps/api/src/modules/notifications/notificationSettings.service.ts`에서 찾는다.
- 앱 정보와 문의는 `apps/web/src/pages/AppInfoPage.tsx`, `apps/web/src/pages/FeedbackPage.tsx`에서 시작한다. 앱 버전·플랫폼 정보는 `apps/web/src/stores/nativeAppInfoStore.ts`, 기기에서 열 수 있는 동작은 관련 브릿지 처리와 함께 확인한다.

## 알림

강원 모드에서 축제 지역 선택과 발송은 강원으로 제한한다. 이전 버전의 여러 시도 설정을 동기화할 때 강원 항목까지 누락되지 않는지 `apps/api/tests/serviceAreaNotificationSync.test.mjs`에서 확인한다.

- 알림함과 읽음 처리는 `apps/web/src/pages/NotificationCenterPage.tsx`, 설정과 기기 등록은 `apps/web/src/pages/NotificationSettingsPage.tsx`, 요청과 조회 키는 `apps/web/src/api/notificationApi.ts`에 있다.
- API 설정과 알림함 저장, 스케줄 생성, 푸시 발송은 `apps/api/src/modules/notifications/` 안에서 책임이 나뉜다. 네이티브의 도착·후기·축제 알림은 `apps/native/src/webview/bridge/`, 네이티브 알림의 알림함 반영은 `apps/web/src/features/notifications/NativeNotificationInboxSync.tsx`를 먼저 확인한다.
- 알림이 없을 때는 사용자 설정, 운영체제 권한, 푸시 기기 등록, 알림함 저장, 실제 기기 도착을 구분한다. 읽음 상태나 계정 전환 수정은 목록과 미확인 표시, 기존 기기 등록에 영향을 주는지 확인한다. 스케줄러와 정리 작업은 `infra/cloud-scheduler/`와 `infra/cloud-run/`에 운영 절차가 있다.
- 앱 아이콘 배지는 알림함과 같은 최근 180일 미확인 총개수를 사용한다. API의 `notificationInbox.repository.ts`가 읽음 필드가 없는 이전 기록까지 세며, `pushDelivery.service.ts`는 증가분 대신 총개수를 `badge`에 담아 iOS가 앱 종료 중에도 반영하게 한다. 재전송은 같은 알림을 중복으로 세지 않는다. 개수 조회만 실패하면 배지 값을 생략해 푸시 전송을 유지한다.
- 앱 실행 중에는 `notificationBadgeSync.ts`가 모든 탭에서 알림함 첫 페이지 Query를 구독한다. 수신·앱 복귀 후 조회와 알림함 읽음 처리 결과를 `routeone:native-notification-badge`로 전달하며, 네이티브 `notificationBadgeBridge.ts`는 현재 로그인 세션의 메시지만 인증 변경 큐에서 처리한다. 알림함 읽음 처리 성공 시 진행 중인 첫 페이지 조회를 취소해 이전 응답이 배지를 되살리지 않게 한다. 로그아웃·만료·계정 전환 정리는 배지를 0으로 만들고 이전 계정의 조회·메시지를 무시한다. 네이티브 도착 알림은 서버 알림함에 반영된 뒤 이 총개수에 포함된다.
- iOS 권한 요청에는 `allowBadge: true`를 포함한다. 사용자가 OS 설정에서 배지를 끄면 표시되지 않으며 Android 숫자 표시는 런처 지원에 따른다. 배지 검증은 API `notificationBadge.test.mjs`, 웹 `notificationBadgeSync.test.mjs`, 네이티브 `notificationBadgeBridge.test.cjs`·`nativeSessionCleanup.test.cjs`를 사용한다. 실제 푸시·아이콘 확인에는 테스트 계정과 기기별 OS 배지 설정을 함께 확인한다.
- iOS에서 GPS 테스트로 즉시 발송하는 도착 알림은 배지 권한이 있으면 현재 아이콘 숫자에 1을 더한 값을 로컬 알림에 담는다. 이후 알림함 조회로 실제 미확인 총개수를 맞춘다. `routeArrivalNotificationBridge.test.cjs`에서 테스트 버튼의 배지 값과 권한이 꺼진 경우의 알림 발송을 확인한다.

## 사진 신고 차단

- 방문 인증은 `apps/web/src/features/my-route/hooks/useRouteVisitProgress.ts`에서 시작한다. API의 `apps/api/src/modules/routes/routeVisit.service.ts`와 `routeVisitPhoto.service.ts`, 네이티브의 `apps/native/src/webview/bridge/visitPhotoBridge.ts`에서 위치·사진 처리 경로를 나눠 찾는다. 이미지 분석 서비스 진입점은 `apps/image-analyzer/src/main.py`다.
- 인증 사진은 앱에서 Cloudflare Images로 직접 보낸다. 웹의 `visitPhotoService.ts`는 전송 주소를 확인하고, 웹으로 재전송할 때 JPEG와 크기를 검사한다. API의 `visitPhotoQuota.ts`는 서버 프로세스마다 사용자별 최근 1분간 발급 요청을 실패 포함 20회로 제한한다.
- 사진을 연결·교체하거나 새로 공개할 때 API는 발급 당시 사용자·방문지·환경, 업로드 완료와 변형 주소를 확인한다. `apps/api/src/modules/images/visitPhotoValidation.ts`에서 Cloudflare 계정 API로 받은 파일을 sharp로 디코딩한다. 10MB(10,000,000바이트) 이내, 긴 변 1280px 이하의 단일 JPEG만 허용한다. 상세와 원본 검사의 시간 한도는 합쳐서 8초이며 동시 파일 검사는 프로세스당 4건이다. 실패하면 DB 반영을 중단한다. 이미 업로드된 파일은 별도 정리 대상이며 사진 비공개 전환과 삭제에는 디코딩이 필요 없다.
- `apps/api/tests/visitPhotoValidation.test.mjs`, `visitPhotoQuota.test.mjs`, `routeAuthorization.test.mjs`에서 원본 검사·발급 제한·소유권과 저장 거절을 검증한다. `apps/web/tests/visitPhotoUpload.test.mjs`에서 앱 위임과 웹 재전송을 구분한다. 실제 저장소 연동은 테스트 계정과 테스트 이미지로 확인한다.
- 사진 신고 관리와 차단 해제는 `apps/web/src/features/photo-report/pages/PhotoReportManagementPage.tsx`, `apps/web/src/features/user-block/pages/BlockedUsersPage.tsx`에서 찾는다. API 신고 처리는 `apps/api/src/modules/moderation/`, 차단은 `apps/api/src/modules/user/userBlock.service.ts`가 진입점이다.
- 사진 공개나 차단을 바꾸면 내 기록에서 보이는 사진과 다른 사용자에게 보이는 장소 사진을 구분한다. 차단의 영향을 받는 공유 목록과 상세도 같이 확인한다. 이미지 삭제와 신고 처리는 테스트 데이터에서만 실행한다.

- 미참조 이미지 정리는 `apps/api/src/modules/images/imageReference.repository.ts`에서 신고 스냅샷의 `photoImageId`·`photoImageUrl`·`photoThumbnailUrl`도 확인한다. 원본 사진 기록이 없어도 신고 처리 상태와 무관하게 참조가 남아 있으면 보존하고, 조회 실패에는 삭제를 중단한다. `orphanImageCleanup.test.mjs`에서 실제 참조 검사와 정리 흐름을 연결해 보존·삭제 직전 새 신고·조회 실패를 확인한다. 스키마 검사는 이미지 참조가 아닌 사진 레코드 ID와 제목을 구분하며, 차단·신고 제외 조건의 병행은 `userBlock.test.mjs`에서 확인한다.

## WebView와 배포

- 새로 빌드한 개발·운영 앱은 각 채널 R2의 `latest/manifest.json`을 사용한다. 운영 앱은 매니페스트의 `minNativeVersion`을 요구하며, 호환되는 번들이 없으면 호환 저장본 또는 내장 번들을 연다. 이미 배포된 운영 1.1.0 바이너리에는 `runtime/v2/latest/manifest.json`이 남아 있으므로 루트의 신규 번들은 1.1.1부터 받는다. 운영 URL을 별도로 지정하는 환경은 `EXPO_PUBLIC_WEB_BUNDLE_MANIFEST_URL_PROD`를 사용한다.
- 웹 번들 발행 대상 경로가 변경되면 `develop`에서는 개발 채널로, `main`에서는 운영 채널로 자동 발행한다. GitHub Actions의 `Publish web bundle to R2`에서 채널을 선택해 수동 발행할 수도 있다. 두 채널은 각 버킷의 `releases/`에 올린 뒤 `latest/manifest.json`을 갱신한다. 운영 보존 정리는 지원 버전 계열의 릴리스에 적용한다. 최소 지원 버전을 충족하는 운영 플랫폼이 하나도 없으면 발행은 실패한다.
- 웹 번들 발행에 사용하는 최소 지원 버전은 루트 `config/web-bundle-runtime.json`에 둔다. 개발 수동 발행에서 `dev_min_native_version`을 지정하면 해당 발행에만 설정 파일의 값을 대신한다. 심사와 TestFlight에는 실제 바이너리가 여는 번들과 영어팩 해시를 함께 확인한다.
- 네이티브 강제 업데이트 정책과 운영 웹 번들은 별도로 발행된다. 현재 강제 업데이트 워크플로는 `develop`의 정책 변경을 개발에, `main`의 정책 변경을 운영에 발행한다. 새 버전 설치가 가능해진 채널부터 강제 업데이트 정책을 올린다.
- 기본 브랜치의 `.github/workflows/notify-discord-deployment.yml`은 두 R2 발행 워크플로의 완료 이벤트마다 최종 결과를 Discord로 한 번 전송한다. 알림 제목은 저장소 이름(`github.event.repository.name`)과 원본 실행 브랜치(`github.event.workflow_run.head_branch`)를 사용해 `🟢 [프로젝트명] 브랜치명 배포 완료`, `🔴 [프로젝트명] 브랜치명 배포 실패`, `⚪ [프로젝트명] 브랜치명 배포 취소`로 표시한다. 제목 바로 아래의 `커밋 메시지`에는 원본 실행의 `workflow_run.head_commit.message` 첫 줄을 최대 1,024자로 표시한다. 첫 줄이 비어 있으면 `제목 없음`으로 표시한다. 수동 발행은 실행 제목 끝의 `[dev]` 또는 `[prod]`로 채널을 구분한다. 발행 워크플로 이름을 변경하면 알림 대상도 함께 갱신한다. `DISCORD_WEBHOOK_URL` Secret 누락이나 전송 실패는 알림 실행에만 경고로 남는다.

- 한국어 UI 문구는 기본 웹 번들에 포함한다. 영어 UI는 웹 빌드에서 해시가 붙은 팩으로 만들고 R2의 `language-packs/`에 따로 발행한다. 설치 앱의 첫 언어 선택은 네이티브에서 영어팩을 받고 검증한 뒤 WebView에 넘긴다. 웹 언어 설정은 해당 번들의 해시에 맞는 저장본을 재사용하고, 내려받기나 검증에 실패하면 한국어와 재시도 버튼을 유지한다.
- 네이티브 웹 번들은 `apps/web/vite.config.ts`에서 CSS를 한 파일로 모은다. `apps/native/scripts/sync-web-build.mjs`는 진입 HTML에 연결되지 않은 CSS가 빌드 자산에 남으면 생성을 중단한다. 화면별 스타일을 바꿀 때는 웹 개발 서버와 함께 앱에 내장된 번들도 확인한다.
- `pnpm native:ios:local`은 같은 빌드의 영어팩을 시뮬레이터 앱에 포함한다. 첫 언어 선택과 WebView 설정 모두 이 팩을 사용하고 영어팩 요청을 R2로 보내지 않는다.
- 영어 사용자로 재실행하면 웹이 영어팩 적용을 마친 뒤 첫 화면을 렌더링한다. 그동안 네이티브 시작 화면에 영어팩 준비 진행률을 전송한다. 다운로드 실패 시에는 안내와 함께 한국어로 시작한다.
- 홈으로 시작할 때는 `AppRouter.tsx`가 홈 본문의 렌더링이 반영될 때까지 웹 번들 준비 신호를 보류한다. 추천 코스 조회는 그 뒤에도 계속할 수 있으며, 브라우저에서 홈 모듈을 기다릴 때는 로딩 안내가 표시된다.
- 앱 안에서 영어로 전환하는 동안은 전역 다운로드 모달로 화면 조작과 앱 내부 뒤로가기를 막는다. 받은 바이트의 진행률을 표시하고, 완료하거나 실패하면 모달을 닫아 전환 또는 재시도를 이어간다.
- 앱 아이콘 원본은 `apps/native/assets/masil.svg`다. iOS·Android는 `app.config.ts`의 아이콘과 정적 시작 이미지(`splash-icon.png`)를 사용한다. 네이티브 로그인은 완성된 `splash-brand-icon.png`, 웹 로그인·파비콘은 `apps/web/public/masil-icon.png`를 쓴다. 홈과 로딩은 `MasilSymbol.tsx`를 공유하며 로그인 준비 스크립트는 별도 SVG를 내장한다.
- `LaunchSymbol.tsx`는 시스템 스플래시와 같은 240pt 이미지를 화면 중앙에 고정한다. 버전 확인에서 WebView 준비로 넘어가도 이름의 불투명도만 처음 시작한 시각을 기준으로 이어서 바꾼다. `apps/native/tests/launchSymbol.test.cjs`에서 심벌 배치와 이름 전환을 확인한다.
- `webBundleProgress.ts`는 번들 다운로드가 시작되면 버전 확인까지 10%, 파일 전송 10~70%, 검증·압축 해제·적용 70~90%, WebView와 언어팩 준비 90~99%로 표시한다. 용량을 모를 때는 숫자를 숨기고, 재시도해도 표시 비율을 낮추지 않는다. 영어팩만 받는 경우에는 99%까지 전송률을 표시한다.
- `NativeWebViewScreen.tsx`는 준비 신호를 받으면 대기 타이머를 해제한다. 진행률을 표시한 경우에만 `DownloadWave.tsx`가 100%에 도달한 뒤 시작 화면을 페이드아웃한다. 동작 줄이기 설정에서는 전환 효과를 생략한다. 다운로드가 없는 실행은 완료 애니메이션을 기다리지 않는다. `apps/native/tests/webViewLanguageChange.test.cjs`에서 단계별 전환을 검사한다. 정적 자산 검증은 웹 번들 동기화 후 네이티브 앱도 다시 빌드한다.
- `NativeWebViewScreen.tsx`의 번들 선택은 화면 진입 시 실행한다. 언어 변경으로 번들을 다시 조회하거나 준비 상태를 초기화하지 않으며, 비동기 준비 결과와 오류 안내는 현재 언어를 읽어 표시한다. `apps/native/tests/webViewLanguageChange.test.cjs`에서 실행 중 언어 전환과 시작 시 언어팩 진행 표시를 확인한다.
- WebView 화면이 보내는 메시지의 종류와 응답은 `apps/native/src/webview/bridge/types.ts`, `index.ts`, 각 브릿지 모듈을 따라간다. 변경 시 웹 브라우저에서의 동작과 네이티브 권한 승인·거절 후 동작을 나눠 확인한다.
- 여행 영상은 `apps/web/src/native-bridge/video.ts`가 MP4를 192KiB씩 나눠 전송한다. `apps/native/src/webview/bridge/videoBridge.ts`는 로그인 세션, WebView, 파일 형식, 전체 크기(최대 64MiB), 조각 순서를 확인한다. iOS는 시스템 공유 시트를 사용한다. Android는 네이티브 빌드에 포함한 `expo-sharing`으로 전달하고 수신 앱이 파일을 읽을 시간을 둔 뒤 임시 파일을 지운다. 웹 번들만 바뀐 이전 앱에는 공유 기능이 없을 수 있다. `apps/native/tests/videoBridge.test.cjs`의 모의 검증과 실제 기기의 저장·취소 확인을 구분한다.
- 도착 알림 메시지는 `injectedScript.ts`에서 요청 시점의 로컬 세션 번호를 읽는다. 같은 WebView의 로그인 전환은 `NativeWebViewScreen.tsx`가 새 번호를 전달하며, 이미 보낸 메시지에는 이전 번호가 남아 네이티브의 현재 세션 검사에서 거절된다. `routeArrivalNotificationInjectedBridge.test.cjs`에서 첫 로그인·세션 전환·기존 요청 번호 보존과 시간 초과·권한 옵션을 구분해 확인한다.
- 앱 바이너리 업데이트 정책은 `apps/native/src/nativeUpdate/`, 원격 웹 번들 선택은 `apps/native/src/config/webBundleUpdateConfig.ts`와 `apps/native/src/webBundle/`에 있다. 시뮬레이터에서 오래된 화면이 보이면 앱 바이너리, 선택된 번들의 버전·채널, API 연결 대상을 구분한다. 발행 흐름은 `.github/workflows/`에서 확인한다.
