# 마실 프로젝트 맥락

## 코드 진입점

| 영역 | 먼저 볼 코드 |
| --- | --- |
| 웹 라우팅과 탭 | `apps/web/src/router/AppRouter.tsx`, `apps/web/src/layouts/BottomTabLayout.tsx` |
| `/home` 추천 코스 | `apps/web/src/pages/HomeRecommendationPage.tsx`, `apps/web/src/features/home/recommendations/` |
| `/home/map` 장소 탐색 | `apps/web/src/pages/HomePage.tsx`, `apps/web/src/features/home/map/`, `apps/web/src/features/home/components/HomePlaceList.tsx` |
| `/home/language`·`/me/language` 언어 선택 | `apps/web/src/pages/LanguageSettingsPage.tsx`, `apps/web/src/stores/appLanguageStore.ts` |
| 일정 만들기·`/my-route` 내 여행·`/shared-route` 둘러보기·여행 기록과 좋아요한 여행 | [일정과 루트](route-flows.md) |
| `/me` 내 정보, `/login`, `/notifications`, 계정과 지역 설정 | [계정과 앱 공통 기능](account-platform-flows.md#인증과-내-정보) |
| 방문 사진, 사용자 차단, 콘텐츠 신고 | [계정과 앱 공통 기능](account-platform-flows.md#사진-신고-차단) |
| API 서버와 추천 코스 | `apps/api/src/server.ts`, `apps/api/src/modules/home-tour-courses/` |
| 네이티브 앱과 WebView | `apps/native/src/App.tsx`, `apps/native/src/components/native-webview/NativeWebViewScreen.tsx`, `apps/native/src/webview/bridge/fetchBridge.ts`, [WebView와 배포](account-platform-flows.md#webview와-배포) |
| 이미지 분석 서비스 | `apps/image-analyzer/src/main.py` |

웹 기능은 대체로 `pages` → `features`·`stores` → `api`·`graphql`로 이어진다. 서버 요청의 공통 처리는 `apps/web/src/lib/graphqlClient.ts`, Fastify 진입은 `apps/api/src/app.ts`, GraphQL 계약과 로그인 사용자 연결은 `apps/api/src/schema.ts`와 `apps/api/src/context.ts`에서 확인한다. 영속 모델은 `apps/api/prisma/schema.prisma`의 MongoDB 모델이 기준이다. 도메인 규칙은 `apps/api/src/modules/`에서 해당 resolver가 위임하는 서비스를 찾는다.

공통 탭 높이와 본문 여백은 `BottomTabLayout.tsx`, 내 여행과 둘러보기 제목은 `components/layout/RoutePageHeader.tsx`, 마이 제목은 `pages/MyInfoPage.tsx`, 웹 기본 글꼴(Pretendard)과 색상, 포커스 표시는 `index.css`에서 맞춘다. 라이트 모드의 기본 화면 배경은 `bg-paper`(#FFFEFA), 옅은 선택 영역은 `bg-brand-50`을 사용한다. 목록이 비었을 때는 `components/feedback/EmptyState.tsx`를 제목과 필터 아래의 목록 영역에 배치한다. 로딩과 오류는 별도로 처리한다. 한국어 안내는 해요체와 “해 주세요”를 사용하고, 자동 일정은 “루트”, 관광공사 원본은 “코스”로 구분한다. 짧은 버튼은 한 줄을 유지하고, 목록의 긴 제목은 생략하되 원문을 접근 가능한 이름이나 상세 화면에 남긴다. 반응형 변경은 390×844와 1440×900에서 확인한다.

## 추천 코스와 지도

- 웹과 API는 `apps/api/src/serviceScope.ts`의 `SERVICE_SCOPE`를 함께 읽는다. 기본값 `"gangwon"`은 강원 18개 시군을 열고 `"all"`은 등록된 16개 시도를 연다. 변경 시 API와 웹을 함께 다시 빌드하고 앱의 WebView 번들도 갱신한다. 웹 `data/serviceAreas.ts`에서 선택지는 `SERVICE_AREA_LIST`, 과거 여행의 지역명 복원은 `REGISTERED_AREAS`를 사용한다.
- 홈에서 `GangwonRegionPicker.tsx`는 `gangwonMapPaths.ts`의 표시용 지도와 목록으로 시군을 선택한다. 추천 방문지는 행정 코드, 관광공사 지역 코드, 좌표 경계 순서로 강원 여부를 확인한다. 지도 관광지의 강원 시군 조회는 `apps/web/src/lib/visitKoreaTourApi.ts`에서 법정동 코드를 사용한다.
- 홈 표지 선택은 `HomeRecommendationPage.tsx`, 앞뒤 카드 표시와 입력 처리는 `HomeCourseStack.tsx`, 스와이프 방향과 전환 판정은 `homeCourseSwipe.ts`가 담당한다. 초반에 세로로 조금 흔들려도 가로로 밀면 한 장 넘어가고, 세로 스크롤로 방향이 확정되면 카드를 유지한다. 선택한 테마가 현재 목록에 없으면 같은 지역의 다른 코스와 전체 보기를 표시한다. 다음 묶음이 있으면 해당 테마의 코스를 더 찾을 수 있다. 표지 위에서 세로로 스크롤한 뒤 상세를 열고 돌아오면 같은 카드와 위치가 유지되어야 한다.

- `useHomeRecommendations.ts`는 선택 지역의 코스 목록을 API의 `homeTourCourses` GraphQL 쿼리로 받는다. API의 `tourCourseSource.ts`는 관광공사 코스 원본을 조회할 때 `VISITKOREA_SERVICE_KEY` 또는 `TOUR_API_SERVICE_KEY`를 사용한다.
- 배포 API에는 위 서버용 키 중 하나가 필요하다. 로컬은 키가 없으면 웹 `.env`의 `VITE_VISITKOREA_SERVICE_KEY`를 보완해 읽지만 `NODE_ENV=production`에서는 읽지 않는다. 추천 조회 실패는 서버 로그의 `Tour course source` 오류를 확인한다. `service key is missing`은 키 설정 누락, `request failed`는 요청 예외이며 허용된 연결·DNS·TLS 오류 코드를 함께 남긴다. HTTP 오류는 상태 코드가, 비정상 응답은 `invalid response`가 표시된다. 원본 오류 메시지와 키가 포함된 URL은 남기지 않는다.
- 코스 원본은 선택 시·도 또는 시·군·구의 경계를 감싸는 원을 계산하고 locationBasedList2에서 요청 페이지 50개만 조회한다. 원 안의 인접 지역 코스는 대표 좌표와 행정 경계를 비교해 제외한다. 여러 시·군·구 선택 시 각 지역 페이지를 병합하고 중복 ID를 제거한다. 지역·페이지별 성공 결과를 메모리에 1시간 저장하며 동시 요청을 공유하고 만료 시 직전 결과를 즉시 반환하면서 백그라운드에서 한 번만 갱신한다. 갱신 실패 후 1분 동안 이전 결과를 유지한다. totalCount는 원형 조회의 후보 수이며 hasNextPage는 원본의 다음 페이지 존재 여부를 나타낸다. 서버 기동 시 전국 목록 수집은 하지 않는다. 한 지역 페이지의 재시도 제한은 총 10초, 시도별 8초다.
- 웹의 `visitKoreaTourApi.ts`는 TourAPI의 `detailInfo2`에서 방문 순서와 방문지별 설명, `detailCommon2`에서 전체 소개와 개별 장소 상세, `detailIntro2`에서 거리·시간·테마를 조회한다. `homeRecommendations.ts`는 목록을 8개씩 표시하고 더 보기에서 원본 페이지와 다음 위치를 이어 쓴다. 목록 테마는 코스 제목으로 분류한다. 카드에 공식 사진이 없거나 표시하지 못하면 코스별 `detailInfo2` 응답에서 방문 순서대로 사용 가능한 `subdetailimg`를 찾는다. 구성 요청은 앱에서 동시에 최대 2건으로 제한한다. 코스를 열면 진행 중인 구성 요청이나 캐시를 재사용하고 선택한 코스의 소개·거리·시간·테마와 개별 장소 상세를 조회한다. 위치가 없는 방문지는 원래 순서에 남기고 지도와 담을 목록에서만 제외한다. 목록 조회 실패와 상세 조회 실패는 각각 해당 화면에서 재시도한다.
- `apps/web/src/lib/tourCourseStopOverrides.ts`는 방문지 상세를 조회하기 전에 관광공사 원본 ID와 이름이 모두 일치하는 항목만 확인된 대체 ID로 연결한다. ID가 없는 국토정중앙천문대는 코스 2987565에서만 연결한다. 구석구석과 대조한 6개 코스는 이전 방문지의 ID·이름이 맞고 같은 순번에 겹친 현재 방문지가 다른 순번에도 반복될 때만 이전 항목을 제외한다. 그 외에는 순번만 같아도 남긴다. 보정 후 같은 ID는 첫 방문에 사진과 서로 다른 설명을 모으고 1번부터 다시 번호를 매긴다. 강릉 2385664·2390089는 오죽헌과 시립박물관이 상세와 좌표를 공유하므로 두 원본 ID를 구분해 각각 표시한다. 장바구니는 같은 장소를 한 번만 담는다.
- 방문지 이름은 번역을 우선한다. 한국어는 코스·장소 ID와 원본명이 일치하는 코스 전용 이름, `tourCourseDetailTitles.ts`에 기록된 검증 당시와 동일한 현재 상세명, 코스 원본명 순으로 정한다. 대한민국 구석구석에서 제목 검색 → 여행코스 → 추천코스를 선택하고, 상세 페이지의 번호순 방문지명으로 대조한다. ID를 바꿀 때는 원본 설명과 현재 상세의 주소·시설을 비교하고, 동명이거나 지구와 개별 업소처럼 범위가 다르면 제외한다. 실시간 키워드 검색을 하지 않는다. 방문 순서나 표시명 보정 변경 시 `useHomeRecommendations.ts`의 `COURSE_STOPS_VERSION`을 올려 구성 및 방문지 캐시를 갱신한다.
- 목록·더 보기에서 대체 사진이 필요한 카드만 코스 구성을 요청하고 개별 장소 상세는 요청하지 않는지 확인한다. 상세에서는 ID·상세 누락, 좌표 누락, 대체 ID 중복, 일시 오류와 재시도를 구분한다. 일부만 담을 때는 상세 조회 결과를 재사용해 버튼에 중복을 뺀 장소 수를 표시하고, 담은 뒤에만 제외한 방문지 수를 토스트로 안내한다. 담을 장소가 없거나 일부만 있는 캐시의 갱신에 실패하면 부분 담기를 막는다. `apps/web/tests/homeRecommendations.test.mjs`와 `apps/web/tests/homeCourseStart.test.mjs`에서 확인한다.
- 홈에서 코스를 선택하면 목록을 유지하고 `HomeCourseDetailsDialog.tsx`를 전체 화면 상세 페이지로 연다. URL의 `course`와 `coursePage`로 새로고침 후에도 해당 코스를 찾는다. `HomeCourseRouteMap.tsx`와 `useHomeCourseMap.ts`는 상세가 화면에 가까워질 때 네이버 지도를 준비한다. 방문 순서는 실제 좌표를 잇는 점선으로 표시한다. `homeCourseMapLayout.ts`는 겹치는 번호를 분산하고, 이동한 번호는 원래 지점과 실선으로 연결한다. 타일이나 좌표 변환이 준비되지 않으면 위치 개략도를 유지한다. 장소 상세를 닫으면 `useHomeCourseDialog.ts`가 읽던 스크롤과 포커스를 복원한다.
- 코스 전체 또는 일부를 담을 때 `CourseDraftSheet.tsx`는 날짜를 정한 초안이 있으면 기존 일정에 추가할지 새로 시작할지 먼저 묻는다. 이 일정을 지울 때만 한 번 더 확인한다. 날짜를 정하기 전에 담은 장소가 있으면 기존 목록에 추가하거나 새 코스만 담도록 선택하고, 빈 목록에는 바로 담는다. 취소하면 기존 목록과 초안이 유지된다. `homeCourseStart.ts`에서 선택을 처리하며 [일정 만들기와 편집](route-flows.md#일정-만들기와-편집)에서 복원 기준을 확인한다.
- 언어 선택은 홈에서 로그인 없이 가능하다. 코스 제목·소개와 방문지별 설명은 `apps/web/src/hooks/useTourCourseLocalization.ts`를, 방문지 이름·주소는 `apps/web/src/lib/placeLocalization.ts`와 API의 `apps/api/src/modules/places/placeLocalization.service.ts`를 먼저 확인한다.
- 지원 지역 판정은 `apps/web/src/features/home/map/serviceRegionSelection.ts`를 확인한다. 경계 JSON은 웹 `apps/web/public/service-region-boundary.json`과 API `apps/api/src/assets/service-region-boundary.json`에 각각 있다. API의 빌드 단계는 API 소스 내부 파일을 `dist/assets`로 복사한다. `apps/api`만 빌드 소스로 사용할 때도 이 파일을 읽을 수 있어야 한다.
- 장소 상세의 반려동물·영유아 정보는 `usePlaceSheetData.ts`에서 소개 정보와 별도로 `detailPetTour2`, `detailInfo2`를 조회한다. `visitKoreaTourApi.ts`와 `placeSheetModel.ts`에서 시설 유무와 동반 조건을 구분한다. `PlaceVisitInfo.tsx`는 이용 시간·반려동물·영유아 세 칸을 유지하고 빈 응답은 정보 없음, 요청 중은 확인 중, 실패는 재시도로 구분한다. 상충하는 동반 안내와 부가 조회 실패는 `apps/web/tests/placeVisitNotes.test.mjs`에서 확인한다.
- `features/home/homePublicCache.ts`는 공개 관광지, 축제, 추천 첫 페이지, 열어 본 코스의 방문지만 IndexedDB에 저장한다. 서비스 범위와 조회 키별로 최대 24시간 이내의 응답을 복원하며 전체 보관 한도는 32건이다. 지도 타일과 계정 정보는 저장하지 않는다. 복원 시 원래 조회 시각을 유지해 관광지 12시간, 축제 6시간, 코스 1시간이 지나면 이전 내용을 보여 주면서 갱신한다. 축제는 현재 시군에 맞춰 표시할 때만 합친다.
- 캐시 검증 시 같은 지역 재진입, 지역·언어 변경, 만료 후 갱신 실패와 수동 재시도, 정상 빈 응답 이후 재진입을 구분한다. `apps/web/tests/homeAttractionModel.test.mjs`와 `apps/web/tests/homeCourseMap.test.mjs`에서 복원 조건과 마커 배치를 확인한다.
- 지도에서 `features/home/homeAttractionRequests.ts`는 지역·날짜·언어별로 장소 페이지, 분류, 혼잡도 요청을 나눠 실패한 요청만 한 번 더 시도한다. 성공한 응답은 메모리에서 5분간 재사용한다. 실패한 분류는 같은 조회 조건의 이전 장소로 보충하고, 일부만 받은 결과는 IndexedDB에 저장하지 않는다. 재시도 안내는 접힌 상태에서는 지도, 펼친 상태에서는 목록에 표시한다.
- 홈 지도 데이터의 조회·번역 Effect·캐시 갱신은 `features/home/useHomeAttractionData.ts`, 관광지·축제의 중복 제거·혼잡도 순위와 번역 결과 병합은 React에 의존하지 않는 `homeAttractionModel.ts`에서 확인한다. `apps/web/tests/homeAttractionModel.test.mjs`는 원문·이미지 보존과 순위 규칙을 검증한다.
- `HomePage.tsx`에서 지도 목록과 장소 검색 결과의 표시 데이터를 함께 만든다. 지도 검색은 장바구니를 변경하고 일정 편집에서 연 검색은 선택한 구간에 장소를 추가한다.
- 장소 상세 길찾기는 현재 자동차만 노출한다. `apps/web/src/features/walking/walkingCoverage.ts`의 `WALKING_DIRECTIONS_ENABLED`는 `false`이며, 별도 도보 버튼·이동수단 선택을 숨기고 남아 있는 도보 선택도 `PlaceBottomSheet.tsx`에서 자동차 기준으로 바꿔 조회·표시한다. 도보 데이터가 서비스 지역 전체를 지원하지 않아 일시 중지한 상태다.
- 길찾기 조회는 `apps/web/src/features/place-sheet/hooks/usePlaceSheetData.ts`, 보관 중인 도보 범위와 경로 계산은 `apps/web/src/features/walking/`에서 확인한다. GPS 좌표를 얻는 동작, 서비스 지역 판정, 도보 데이터 지원 범위는 서로 다른 조건이다.
- 도보 Worker는 인라인 번들로 실행하고, 강릉 보행로 JSON은 웹에서 필요할 때 조회한다. 네이티브의 `apps/native/scripts/sync-web-build.mjs`는 같은 JSON을 data: URL로 포함한다. Worker와 데이터 로딩을 바꾸면 `apps/web/tests/walkingRouting.test.mjs`와 `walkingNativeBundle.test.mjs`로 실제 경로 계산과 data: 모듈 패키징을 함께 확인한다.

## 실행 환경

| 루트 명령 | 적용 범위 |
| --- | --- |
| `pnpm dev:web` | 웹 개발 서버를 실행한다. |
| `pnpm api:local` | API에 `apps/api/.env`를 적용한다. |
| `pnpm api:dev` | API에 `apps/api/.env.development`를 우선 적용하고 없는 값은 `apps/api/.env`에서 채운다. 이미 설정된 프로세스 환경변수는 유지한다. |
| `pnpm native:ios:local` | `apps/native/.env`를 사용해 iOS 로컬 설정과 WebView 번들을 준비하고 Expo로 실행한다. |
| `pnpm native:ios:dev` | `apps/native/.env.development`로 개발용 프로젝트와 번들을 준비하고 Xcode에서 `MasilT.xcworkspace`를 다시 연다. |
| `pnpm native:ios:prod` | `apps/native/.env.production`으로 운영용 프로젝트와 번들을 준비하고 Xcode에서 `Masil.xcworkspace`를 다시 연다. |

API 환경 선택은 `apps/api/src/lib/serverEnv.ts`에서 확인한다. iOS 환경과 번들 생성은 `apps/native/scripts/run-ios-local.mjs`, `apps/native/scripts/prebuild-ios.mjs`, `apps/native/scripts/sync-web-build.mjs`에서 확인한다. 시뮬레이터 화면이 웹 개발 서버와 다르면 앱이 실행 중인 WebView 번들과 브릿지가 가리키는 API를 각각 확인한다. 네이티브 앱의 `EXPO_PUBLIC_API_URL`은 `fetchBridge.ts`에서 사용한다.

dev와 prod를 전환할 때 이전 `ios/` 프로젝트를 `apps/native/.expo/ios-projects/`에 보관하고, 요청한 환경의 프로젝트를 복원하거나 새로 만든다. 같은 환경을 다시 실행하면 현재 프로젝트를 갱신한다. Xcode 자동화 권한을 허용하면 현재 저장소의 열린 iOS 워크스페이스를 닫고 준비된 워크스페이스를 다시 연다.

다른 프로젝트와 로컬 API 포트가 겹치면 `apps/api/.env`의 `PORT`, `apps/native/.env`의 `EXPO_PUBLIC_GRAPHQL_ENDPOINT`(우선) 또는 `EXPO_PUBLIC_API_URL`, `apps/web/.env`의 `VITE_GRAPHQL_PROXY_TARGET`을 같은 마실 API 포트로 맞춘다. 서버가 HTTP 200을 반환해도 다른 프로젝트일 수 있으므로 `homeTourCourses`와 `loginWithNativeOAuth`가 해당 GraphQL 스키마에 있는지 확인한다. Native 환경값을 바꿨으면 Metro를 재시작하고 앱을 다시 불러온다. Xcode 빌드 환경은 `node apps/native/scripts/sync-xcode-env.mjs .env none`으로 함께 맞춘다.

## 커밋 전 검사

새로 클론한 저장소에서는 `git config --local core.hooksPath .githooks`로 한 번 연결한다. 이후 터미널과 Fork에서 커밋할 때 임시 폴더에 스테이징한 내용만 복원해 검사한다. 실패하면 커밋이 만들어지지 않고 `[pre-commit]` 로그가 검사 이름과 원인을 보여준다. Fork에서는 Activity Manager에서 실행 출력을 확인한다.

- 변경 영역의 TypeScript 타입 검사와 변경한 웹 TS·TSX 파일의 ESLint를 실행한다. 네이티브 타입 검사에는 로컬에서 생성한 WebView 번들이 필요하다.
- `scripts/related-tests.mjs`가 테스트의 import, 웹 SSR 모듈 경로와 소스를 직접 읽는 경로 리터럴을 따라 관련 Node 테스트를 선택한다. 새로 추가·수정한 테스트도 포함하며 다른 앱의 소스를 참조하는 네이티브 테스트도 선택한다. 동적으로 조합한 경로는 추적하지 못하므로 관련 테스트 선택 결과를 확인한다.
- 앱의 의존성·컴파일 설정은 해당 앱 전체, 루트 의존성 변경은 전체 테스트로 넓힌다. API의 `schema.ts`·Prisma 스키마 변경은 웹·API 전체, 웹 `.graphql` 변경은 웹 전체로 넓힌다. iOS 도착 알림 모듈 변경에는 기존 Swift 테스트도 실행하므로 Swift 컴파일러가 필요하다.
- 선택한 테스트 파일과 연결된 자동 테스트가 없는 구현을 로그에 표시한다. 실제 DB에 쓰는 `.integration.test.*`는 제외하고 테스트 DB를 지정해 따로 실행한다.

`node scripts/pre-commit.mjs --plan`으로 스테이징한 변경의 선택 결과만 확인하고, `node scripts/pre-commit.mjs --all`로 전체 타입·웹 lint·기존 자동 테스트를 실행할 수 있다. `--all --plan`은 전체 검사 목록만 보여준다. 선택 규칙과 실제 Git 훅의 차단·통과 동작은 `node --test scripts/related-tests.test.mjs scripts/pre-commit.test.mjs`로 검증한다.

## 로컬 QA와 PR 검사

Node 24, 저장소 지정 pnpm과 Git을 사용한다. 처음에는 `pnpm install --frozen-lockfile`, `pnpm --filter api prisma:generate`, `pnpm exec playwright install chromium`을 실행한다. 전체 검사는 Swift 컴파일러, Bash, 로컬 mongod와 mongosh 또는 Docker가 필요하다. 27187(DB)과 4179(Vite) 포트는 비워 둔다.

| 명령 | 확인할 내용 |
| --- | --- |
| `pnpm qa:quick` | HEAD 대비 스테이징·작업 폴더·새 파일을 기존 선택기로 검사한다. 경로를 인자로 주면 해당 변경만 선택한다. 예를 들어 `pnpm qa:quick apps/web/tests/homeCurrentRegion.test.mjs`로 실행한다. 연결된 검사가 없으면 실패로 종료한다. DB 통합 검사는 전체 검사에서 실행한다. |
| `pnpm qa:all` | 임시 복사본에서 스크립트, 웹 단위·서버 렌더링 컴포넌트, API 단위·통합, 네이티브 JS·Swift, 웹 ESLint, API·웹 빌드와 타입 검사, WebView 번들, 네이티브 타입, Chromium을 검사한다. |
| `pnpm qa:ui` | Playwright UI에서 로그인 없는 언어 전환과 새로고침을 재생한다. 외부 요청과 지도·관광 프록시를 차단하고 GraphQL을 모의 처리한다. |
| `pnpm qa:report` | 최근 실행 로그와 마지막 Chromium HTML 보고서를 연다. `--text`는 로그만 출력한다. 실패한 브라우저 검사의 스크린샷과 Trace는 HTML에서 연다. |

`qa-results/latest.log`에서 기능별 테스트명과 실패한 단언의 기대값·실제값, 빌드 진단을 확인한다. 브라우저를 실행하지 않은 빠른 검사 후에는 이전 브라우저 결과가 남아 있다. DB 검사는 임시 replica set에 Prisma 인덱스를 생성한 뒤 실행하고 종료 시 정리한다. 외부 개발 DB 변수는 전체 검사에 전달하지 않는다.

develop·main 대상 PR의 생성·추가 커밋·재오픈 시 Linux 러너 두 대와 macOS 러너 한 대에서 병렬 실행한다. 웹·네이티브 JS·스크립트·Chromium 결과는 `qa-regression`, API·lint·빌드·타입 검사 결과는 `qa-build`, Swift 결과는 `qa-swift`에 7일 보관한다. 두 브랜치에 `PR regression gate`를 필수 상태 검사로 설정한다. 실기기 권한·푸시·실제 WebView 실행·스토어 패키징은 별도 확인한다. 루트 package.json은 두 R2 배포의 push 대상이므로 운영 반영 전에 배포 일정을 확인한다.

같은 저장소의 PR에서는 `PR regression gate`가 세 검사 결과를 모아 `DISCORD_PR_WEBHOOK_URL`로 PR 채널에 전송한다. 재실행 시에도 해당 실행 링크와 결과를 보낸다. 시크릿 누락이나 전송 실패는 경고로 남기며 QA 판정에는 영향을 주지 않는다.
