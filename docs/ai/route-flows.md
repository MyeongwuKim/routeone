# 일정과 루트

## 일정 만들기와 편집

- 추천 코스 담기, 장소 편집, 구간 장소 추가, 가져올 일정 선택, 둘러보기 필터는 `apps/web/src/components/feedback/BottomSheet.tsx`를 공유한다. 공통 팝업은 제목과 닫기 버튼, 배경 탭·Escape, 안전 영역과 스크롤을 관리한다. 선택·확인과 뒤로가기 동작은 각 화면이 정한다. 팝업이 열릴 때 바깥 대화상자의 스크롤 위치가 0으로 유지되는지, 긴 목록에서 하단 버튼을 누를 수 있는지 확인한다.

- 일정 구간에서 전체 검색을 열면 `PlaceCartRouteResultStep`이 선택한 날짜와 삽입 위치를 담은 콜백을 `HomePage`에 전달한다. 검색 결과와 장소 상세 모두 편집 중인 일정에 직접 추가한다. 임시 저장한 일정을 복원한 뒤에도 장바구니가 유지되고 실행 취소가 되는지 확인한다.

- 담은 장소는 `apps/web/src/stores/placeCartStore.ts`, 일정 입력과 결과 편집은 `apps/web/src/features/route-checkout/`에서 찾는다. `useRouteCheckout.ts`에서 흐름을 보고, `useRouteResultEditor.ts`에서 날짜·방문 순서 편집, `routePlanBuilder.ts`에서 일정 계산을 추적한다.
- 새 여행은 담은 장소 → 날짜·시간·여행 속도 → 출발지 → 여행 일정 순이다. `useRouteCheckoutDraftSession.ts`는 기존 tempo 단계 초안을 schedule로 복원하며, 선택한 속도가 없을 때만 보통을 사용한다. `TripDateRange.tsx`와 `useTripDateRange.ts`가 탭·드래그를 처리한다. 드래그 미리보기는 저장하지 않으며, 손을 놓으면 양 끝 날짜를 포함한 일수와 현지 시작일을 반영한다.
- 결과 편집의 상태 소유·저장 중 변경 차단·이동시간 조회 연결은 `useRouteResultEditor.ts`에 둔다. `models/routeResultEditorState.ts`는 초기화·적용/취소 reducer와 초안·적용본에 공통인 일정 계산을 담당하며, `routeResultEditorModel.test.mjs`와 `routeResultEditor.test.mjs`로 규칙과 Hook 연결을 나눠 확인한다.
- `PlaceCartRouteResultStep.tsx`는 일정 편집에 들어갈 때 초안을 보관한다. 순서 편집 중 취소하면 직전 초안으로 돌아가며 완료하면 바로 적용한다. 일반 화면의 수정은 즉시 적용한다. 실행 취소는 초안에 함께 보관한 직전 적용본 하나를 복원한다. 자동 일정의 순서 비교에는 차량 이동시간으로 재배치한 결과를 쓴다.
- `PlaceCartRouteDayCard.tsx`에서 `RouteDayTimeline.tsx`와 `RouteOrderEditor.tsx`를 전환한다. 드래그 중 위치는 `useRouteDayDrag.ts`에서 관리하고 놓을 때 순서를 바꾼다. 날짜 간 이동은 출발 일차와 장소 ID로 방문을 찾는다. 빈 날짜가 생기면 저장 시 적용될 일수를 하단에 표시한다. `RouteInlineMap.tsx`의 직선은 방문 순서 미리보기이며 저장하지 않는다.
- 자동 배치는 장소가 충분하면 선택한 모든 DAY에 최소 한 곳을 남기고 종료 시각 안에 들어오는 후보 중 확인된 휴무일·영업시간 위반이 적은 순서를 우선한다. 방문 수·이동거리·식사와 카페 시간대도 비교한다. 장소보다 일수가 많으면 앞 날짜부터 배치하며, 시간이 부족해도 장소를 버리지 않고 일정 초과로 표시한다. 편집 후 재계산은 수동 방문 순서와 DAY별 출발지를 유지한다. `apps/web/tests/routePlanBuilder.test.mjs`에서 날짜 분배·근접 장소 묶음·장소 보존·저장 일수와 편집 재계산을 확인한다.
- `routePlanBuilder.ts`는 종료 시간 안에 들어오는 후보를 우선하고 식당 연속 방문, 같은 끼니 중복과 하루에 몰린 식당을 줄인다. `utils/routeMealWindows.ts`의 점심 11:30~13:20, 저녁 17:30~19:10은 방문 시작 기준이다. 식당이 많거나 시간이 짧으면 시간대를 벗어날 수 있다.
- `hooks/useRoutePlanDrivingTimes.ts`는 자동 일정의 차량 이동시간을 반영한 뒤 `utils/routeDrivingReview.ts`에서 식사 충돌이 줄어드는 대안 하나를 고른다. 바뀐 구간을 조회해서 종료 시간 초과와 영업시간 위반 건수가 늘지 않고 식사 충돌이 줄 때만 적용한다. 구간 조회 실패, 편집자가 지정한 순서, 공유 원본 일정은 자동으로 바꾸지 않는다.
- 결과 DAY 카드의 `RouteBreakPanel.tsx`는 식사와 카페가 빠진 구간에 한 번에 한 곳을 제안한다. `utils/routeBreaks.ts`는 담긴 장소를 제외하고 방문지와의 거리 및 직선 우회 거리로 정렬한다. `hooks/useRouteBreakPlaces.ts`는 지도 후보가 부족하면 해당 방문지 6km 이내 음식점을 찾는다. 관광공사 소개의 영업시간·휴무일을 `utils/routeOpening.ts`로 판정해 닫힌 후보를 제외하고, 사용자가 고른 곳은 경고만 한다. 일반 화면에서 추가한 추천 장소는 실행 취소로 뺄 수 있다. `routeBreaks.test.mjs`, `routeOpening.test.mjs`, `routeResultEditor.test.mjs`를 함께 확인한다.
- `useRouteCheckoutSave.ts`가 새 일정 저장과 기존 루트에 일정 추가를 나눈다. `apps/web/src/api/routeCheckoutApi.ts`가 날짜별 출발지, 장소 스냅샷, 방문 순서를 API 입력으로 바꾸고 `apps/web/src/api/routeApi.ts`로 요청한다. 비어 있는 날짜 제거와 날짜 번호 재계산도 이 입력 변환에서 확인한다.
- 저장 과정에서 로그인이 필요하면 `AppRouter.tsx`가 로그인 뒤 돌아갈 경로와 배경 화면을 유지한다. 로그인 흐름을 바꾸면 저장 전 편집 상태가 유지되는지도 확인한다.
- 작성 중인 일정 한 개는 `apps/web/src/stores/routeCheckoutDraftStore.ts`가 이 기기의 localStorage에 보관한다. `useRouteCheckoutDraftSession.ts`가 새 일정·공유 복사·기존 루트 DAY 추가의 문맥을 구분하고, `RouteCheckoutProvider`가 단계·날짜·템포·출발지·장소와 적용 전후 결과 편집을 저장한다. 홈의 이어서 만들기로 재개하며, 담은 장소가 바뀌면 날짜·템포는 유지하고 이전 장소의 편집과 저장 시도 ID는 초기화한다. 지난 날짜는 날짜 선택부터 다시 확인한다.
- 저장 성공과 명시적 초안 삭제는 해당 초안을 제거하고 실패·로그인 안내·세션 만료는 유지한다. 생성 시 최초 전송 본문 JSON(`createAttempt.inputKey`)과 요청 ID를 함께 보관한다. `routeCheckoutApi.ts`의 `restoreRouteCreateRequestInput`이 이동 시간만 자동 갱신된 재시도를 구분하고 최초 본문을 복원해 같은 ID로 전송한다. 이미 저장된 자기 일정의 날짜 중복 검사에 막히지 않고 서버 결과를 확인한 뒤 장바구니·초안을 정리하며, 날짜·장소·체류시간 등을 직접 바꿨으면 현재 입력을 별도 저장으로 처리한다. 비로그인 초안은 로그인 계정에 승계하며, 명시적 로그아웃·계정 전환·탈퇴와 다른 계정 로그인에서는 제거한다. `routeCheckoutDraftStore.test.mjs`, `routeCheckoutDraftSession.test.mjs`, `routeCheckoutDraftLifecycle.test.mjs`, `routeCheckoutApi.test.mjs`, `routeResultEditor.test.mjs`에서 복원·계정 분리·정리·응답 유실과 이동 시간 변경 후 재시도를 확인한다.
- 추천 코스에서 ‘기존 일정에 추가’를 선택하면 `models/addCourseToDraft.ts`가 중복을 제외하고 초안에 먼저 반영한다. 자동 일정은 기존 조건으로 다시 계산하고, 직접 편집한 일정은 마지막 날 끝에 추가한다. 새 장소가 있을 때만 저장 시도 ID를 초기화한다. 같은 카트에서 만든 일정은 카트도 함께 갱신한다. 공유 복사·기존 루트 DAY 추가·별도 카트가 있는 일정은 초안의 장소로 이어간다. `homeCourseStart.test.mjs`와 `addCourseToDraft.test.mjs`에서 선택 전후의 상태와 편집 복원을 확인한다.
- API의 `apps/api/src/modules/routes/route.resolver.ts`에서 `routeCommand.service.ts`로 이어진다. 생성 재시도의 중복 방지와 루트·DAY·방문지가 함께 쓰이는 트랜잭션은 이 서비스가 사용하는 기존 경로를 따라간다. 편집은 저장된 방문 기록과 순서를 보존하는지 확인한다.

## 내 루트와 방문 기록

- 내 여행의 여행 기록 링크는 `/me/routes?from=my-route`로 이동한다. 기록 화면과 로딩 중 뒤로가기는 이 경로에서 내 여행으로, 마이에서 진입하면 마이로 돌아간다. 내 여행에 표시하는 완료 건수에는 기간만 지난 미완료 일정을 포함하지 않는다.
- `MyRouteHistoryCover.tsx`는 본인의 방문 사진을 최대 세 장까지 표시한다. 인증 사진이 없으면 방문 장소의 대표 사진을 사용한다. 표지를 누르면 해당 날짜와 방문지가 열리는지, 사진이 없거나 모두 실패하면 풍경 표지가 보이는지 확인한다.

- `/my-route`는 `apps/web/src/pages/MyRoutePage.tsx`에서 `routeApi.myRoutes()`를 조회한다. 편집 상태는 `apps/web/src/stores/routeEditFlowStore.ts`, 이전 루트 목록은 `apps/web/src/features/my-route/pages/MyRouteHistoryPage.tsx`에서 찾는다.
- Prisma의 루트 진행 상태 `DRAFT`·`ACTIVE`·`COMPLETED`, 공유 범위 `PRIVATE`·`PUBLIC`, 방문지 상태 `PENDING`·`VISITED`·`SKIPPED`는 별개다. 시작·날짜 편집·삭제는 `routeCommand.service.ts`, 조회는 `routeQuery.service.ts`, 방문 진행은 `routeVisit.service.ts`를 먼저 확인한다.
- 서버 내부의 `RouteStop.visitRevision`은 방문 기록 저장마다 증가한다. `routeStopVisitVersion.ts`가 조회했던 상태·번호를 저장 조건에 포함해 `PENDING → SKIPPED → PENDING` 뒤 늦게 끝난 요청도 거절한다. 기존 MongoDB 문서의 누락·null은 0으로 처리하고 첫 저장에서 번호를 남긴다. 방문·도착·사진·시간 수정, 건너뜀·취소, DAY 마무리와 전체 완료가 같은 비교 규칙을 사용한다. 여러 장소는 같은 상태·번호끼리 묶고 일부라도 충돌하면 트랜잭션을 원복한다. 재시도도 처음 읽은 번호를 유지한다.
- 방문 기록 충돌은 HTTP 409와 `USER_FACING_ERROR`로 전달한다. 웹은 해당 Mutation을 재전송하거나 성공으로 처리하지 않고 목록·상세·기록 등의 캐시를 무효화한다. 방문·건너뜀의 알림 복구도 이전 대상 대신 서버에서 재조회한 최신 대상을 사용하며, 재조회 실패에는 journal을 남긴다. GraphQL의 입력·출력 필드는 유지하므로 변경 번호는 클라이언트에 노출하지 않는다.
- 사진 삭제의 원본 정리는 조건부 기록 저장과 사진 숨김이 확정된 뒤 실행한다. 충돌로 거절되면 원본 삭제 요청도 보내지 않는다. 저장 후 원본 정리 실패는 사진 교체와 같은 방식으로 로그를 남기며 확정된 기록 삭제를 되돌리지 않는다.
- 장소의 건너뛰기·취소는 `setRouteStopSkipped`, 선택 DAY 마무리는 `finishRouteDay`로 처리한다. 소유자가 시작한 일정에서 날짜·수정 기한을 검사하고, 마무리는 선택한 DAY의 `PENDING`만 `SKIPPED`로 바꾼다. 건너뜀은 실제 방문 수·체류 통계에 넣지 않으며, 모든 장소가 방문 또는 건너뜀이면 루트를 완료한다. 완료 루트의 건너뜀을 취소하면 진행 중·비공개로 돌아간다.
- `route.shared.ts`의 `refreshRouteProgress`는 루트 진행 상태·사진의 루트 공개 범위·미완료 루트의 후기 알림 정리를 같은 트랜잭션에서 처리한다. 방문 취소도 방문 기록·통계·사진 변경부터 이 정리까지 함께 저장한다. 이미 비공개인 루트도 재시도 때 정리해 과거의 부분 실패를 복구하며, 사진별 명시적 공개 동의는 유지한다. `routeProgressPrivacy.test.mjs`에서 실패 시 원복·재시도·기존 불일치 복구와 실제 장소 사진 조회 범위를 확인한다.
- 웹의 `useRouteSkippingMutation.ts`는 API 확정 전후의 도착 알림 전환과 캐시 갱신을 담당한다. 결과를 확인하지 못하면 방문 상태를 추측하지 않고 전환 journal을 남겨 재조회한다. `routeDisplay.ts`의 `isVisitedStop`·`isSkippedStop`·`isResolvedStop`으로 방문 수와 일정 진행률을 구분하며, 다음 목적지·도착 알림·이동 구간은 건너뛴 장소를 제외한다. 내 기록·공유·포스터도 방문과 건너뜀을 구분한다.
- 건너뛰기·취소·DAY 마무리는 Mutation의 `pendingOperation`으로 `RouteSkippingProgressDialog.tsx`를 표시한다. 경로 점이 다음 지점으로 넘어가고 취소에서는 반대 방향으로 움직이며, 동작 줄이기 설정과 숨겨진 화면에서는 각각 정지·일시정지한다. 실제 저장·알림 처리가 끝날 때까지 배경 조작·닫기·Escape를 막고 성공/실패 시 해제한다. 앱 내부 뒤로가기는 `main.tsx`에서 라우터보다 먼저 설치한 `lib/historyNavigationGuard.ts`가 잠금 기간에만 되돌린다.
- 건너뛰기의 사전 알림 준비·저장 성공 후 반영·실패 복구는 시작 당시 설정을 재사용하지 않고 QueryClient의 최신 도착 알림 설정을 읽는다. `routeArrivalNotificationService.ts`는 설정/기기 준비 대기 뒤에도 확인하고, 기기 등록 완료를 기다리던 중 OFF로 바뀌었다면 마지막에 빈 대상을 다시 전송해 해제한다. OFF에서는 위치 확인과 권한 요청도 하지 않는다.
- 방문 완료·취소의 알림 전환은 `services/routeVisitArrivalTransition.ts`가 요청별 원본 목록·journal·진행 잠금·사전 등록·실패 복구를 소유한다. `useRouteStopVisitMutation.ts`는 낙관적 목록·캐시·입력창·토스트를 처리하고, Mutation 실행 시점과 성공 콜백 시점의 언어 문맥을 각각 전달한다. 결과 불명이나 최종 알림 실패에는 journal을 남긴다. `routeStopVisitMutation.test.mjs`에서 실제 QueryClient·MutationObserver와 복구 모듈을 연결해 검증한다.
- 방문·사진·체류시간 요청은 `authToken.ts`의 `createAuthSessionRequest`로 시작한 세션을 기억한다. 세션이 바뀌면 이어지는 위치·업로드·API 요청과 캐시·입력창·토스트·알림 반영을 중단하며, 도착 알림 서비스 내부의 설정·앱 정보 조회 뒤에도 확인한다. 작업 잠금은 계정 정리 세대가 그대로일 때만 해제해 새 세션의 잠금을 건드리지 않고, 토큰 갱신 때는 자신의 진행 표시와 잠금을 정리한다. 같은 토큰의 재로그인·늦은 성공/실패·업로드 및 알림 대기 중 전환도 `routeStopVisitMutation.test.mjs`에서 확인한다.
- DAY 선택·펼침·팝업 대상과 확인된 장소 표시는 controller와 `useDayRoutePopupState.ts`, 편집 여부·장소/출발지 draft·삭제 DAY·배치 비교 기준은 `useDayRouteLayoutEditor.ts`가 소유한다. 편집 세션이 기존 드래그·출발지·배치 저장 Hook을 연결하고 저장 성공 또는 취소 때 초안을 초기화한다. `dayRouteControllerSync.test.mjs`는 날짜 전환·서버 재조회·이동/삭제/체류시간/출발지·드래그·저장 실패와 재시도를 함께 확인한다.
- DAY 상세의 GPS 테스트 대상·적용 좌표·진행 상태와 네이티브 위치 적용/해제는 `useDayRouteGpsTest.ts`가 소유한다. controller는 해당 값을 화면에 연결하고, 지도 팝업 안의 좌표 조작·자동 걷기는 기존 `useGpsTestLocation.ts`가 담당한다. `dayRouteGpsTest.test.mjs`와 `dayRouteControllerSync.test.mjs`에서 세션 조건·기기 응답·중복 명령·화면 연결을 확인한다.
- 건너뛰기 검증은 API의 `routeSkipping.test.mjs`·`notificationArrivalSync.test.mjs`, 웹의 `routeSkippingProjection.test.mjs`·`routeSkippingUi.test.mjs`·`routeSkippingMutation.test.mjs`·`dayRouteControllerSync.test.mjs`·`historyNavigationGuard.test.mjs`와 기존 도착 알림 테스트를 사용한다. 1→2→3 중 2를 건너뛴 경우, 1·3 방문 후 남은 2를 포함해 마무리하는 경우, 취소·재요청·권한·실패·계정 전환·저장 중 DAY 전환과 복구 재조회를 확인한다. 알림 설정의 대기 중 ON/OFF 변경, 즉시 중복·닫기 차단, 잠금 해제 뒤 이동도 확인한다. 진행 대화상자의 실제 터치·Escape·BrowserRouter/HashRouter 뒤로가기·동작 줄이기·좁은 화면·다크 모드는 브라우저에서 별도로 확인한다.
- `apps/api/tests/routeVisitConcurrency.test.mjs`는 실제 서비스 호출에서 한 요청의 조회 결과만 보류해 건너뛰기·취소 후 늦은 저장, DAY 부분 갱신 원복, 재시도와 HTTP 409 전달을 확인한다. `ROUTEONE_TEST_LOCAL_MONGO=1`로 `routeVisitVersion.integration.test.mjs`를 명시 실행하면 로컬 MongoDB의 임시 DB에서 누락·null·0·기존 번호의 조건부 저장을 검사하며, 모든 fixture를 롤백하고 테스트 DB도 정리한다. 웹의 `routeStopVisitMutation.test.mjs`·`routeSkippingMutation.test.mjs`·`graphqlClient.test.mjs`에서 재전송 차단·최신 대상 복구·캐시 재조회와 계정 전환을 확인한다.
- 일정 시작이 끊기거나 재시도되는 경우 `apps/web/src/features/my-route/components/RouteStartAttemptRecoveryCoordinator.tsx`를 함께 본다. 도착 알림은 `RouteArrivalNotificationCoordinator.tsx`, 사진과 위치 인증은 [사진·신고·차단](account-platform-flows.md#사진-신고-차단)과 연결된다.
- 일정이나 방문 상태가 바뀌면 현재 목록과 상세에 더해 완료 기록, 장소 통계, 알림 중 해당 데이터를 쓰는 화면의 갱신을 확인한다.

## 여행 카드

- 마이 → 여행 기록 → 추억 만들기 → 여행 카드에서 편집한다. 목록에서는 여행 전체로, 일차 상세에서는 현재 보고 있는 DAY로 열린다. `MyRouteHistoryPage.tsx`에서 `useTravelCardEditor.ts`를 호출하며 최신 소유자 기록의 완료 일차만 선택할 수 있다.
- `TravelCardRange.tsx`에서 여행 전체와 DAY를 전환하고 방문 장소와 이동 경로를 따로 표시한다. 경로는 같은 날의 방문지를 순서대로 이은 직선이다. `models/travelCardPages.ts`는 기록을 한 장에 최대 6곳까지, DAY 사진은 4장까지 나눈다. 전체에서는 대표 사진을 고른다. 저장과 공유는 현재 보이는 한 장에 적용된다.
- `useCardEditorDialog.ts`가 포커스와 뒤로가기를 처리한다. 다른 날짜나 페이지에 미저장 편집이 남아 있어도 `CardDiscardDialog.tsx`에서 종료를 확인한다.
- `models/travelCard.ts`는 기존 완료 DAY 판정을 재사용해 실제 방문의 인증 사진 후보를 정렬·중복 제거한다. `services/travelCardRenderer.ts`의 초안 준비는 사용 가능한 사진 최대 네 장을 고르고, 앞 사진이 실패하면 뒤 후보를 읽는다. 전부 건너뛴 DAY와 미완료 DAY는 후보에서 제외하며 사진 없는 방문 기록은 방문 장소만으로도 카드를 만들 수 있다.
- `useTravelCardEditor.ts` 한 곳이 제목·선택 문장·사진 순서·초점 위치·배율·스타일·배경의 임시 편집본을 소유한다. 계정·루트·닫기 변경은 세션 번호로, 연속 편집은 생성 번호로 오래된 결과를 제외한다. 편집하지 않은 기본 제목·날짜는 앱 언어를 따르고 직접 쓴 제목·문장은 유지한다. 초안 영구 저장과 기기 간 동기화는 하지 않는다.
- `TravelCardEditor.tsx`는 미리보기·문구·내보내기를, `TravelCardPhotoEditor.tsx`는 사진 선택·순서를 표시한다. `TravelCardPhotoCrop.tsx`는 사진 이동·두 손가락 줌·배율과 위치 슬라이더를 다루며 이미지 원본 크기와 제스처 좌표만 자체 관리한다. 모바일에서는 완성본 아래 사진·문구·기록·스타일·배경 탭을 전환한다. 사진은 가로로 끌거나 순서 버튼으로 옮기고, 화살표로 편집 영역을 넓힐 수 있다. 전체와 DAY가 8가지 스타일과 앨범을 포함한 7가지 배경 선택지를 공유한다. 사진별 실패 표시는 실제 PNG의 대표 사진·포함 사진과 구분하며 실패한 후보를 다시 시도할 수 있다.
- `utils/travelCardPhotoLayout.ts`는 크롭 화면·제스처·PNG가 공유하는 이미지 사각형 계산이다. 100%는 기존 틀 채움이며 전체 보기 크기부터 300%까지 조절한다. `전체 보기`는 사진을 가운데에 모두 표시하고 여백은 카드의 아이보리색으로 채운다. `틀 채우기`는 100%·가운데로, `가운데로`는 배율을 유지하고 위치만 복원한다. 순서 변경은 사진별 구도를 유지하되 새 프레임의 전체 보기 크기보다 작으면 그 크기로 표시한다. 교체한 새 사진은 기본 구도로 시작한다.
- 대표 카드는 1080×1350 PNG 한 장이다. 렌더러는 사진 수별 배치와 초점 비율을 캔버스에 적용하고 실제 출력 글꼴로 제목·한 줄 너비를 검사한다. 같은 PNG를 미리보기와 저장·공유에 사용한다. `routeCompletionPoster.ts`의 기존 이미지 읽기와 저장·공유를 재사용하고, 웹 공유의 파일 준비 뒤에도 편집 세션을 확인해 닫힌 카드의 공유·저장이 새로 시작되지 않게 한다.
- `routeCompletionPoster.ts`의 `resolveRoutePosterPhotoSource`는 `routeone-test:` 인증 사진 주소를 SVG로 바꾸며 PNG 생성과 선택·후보 썸네일·크롭 화면이 함께 사용한다. 실제 사진 URL과 앨범의 data URL은 그대로 유지한다. 테스트 계정의 표시 회귀는 `travelCardEditor.html?testPhotos=1`과 `travelCardPhotoSources.mjs`에서 9개 편집 이미지의 디코딩을 확인한다.
- 앨범 선택은 기존 네이티브 사진 브리지에 `library`만 전달하며 업로드 대상을 보내지 않는다. 카드·배경·영상의 앨범 사진은 `utils/travelLocalMedia.ts`에서 파일 형식과 헤더, 20MiB·5천만 화소 한도를 확인한다. 기기에서 카드·영상 사진은 최대 1920px로 줄이고 배경은 1080×1350으로 자른다. `routeCompletionPoster.ts`는 세션 전환 시 사진 캐시를 지우고 이전 다운로드 결과를 폐기한다. 카드 편집은 루트·방문·GPS·인증 사진·공개 동의를 변경하지 않는다. iOS 저장·공유는 시스템 시트에 전달하는 동작이며 취소를 저장·SNS 게시 완료로 안내하지 않는다.
- 자동 테스트는 `apps/web/tests/travelCard.test.mjs`와 기존 `routePosterThemes.test.mjs`를 사용한다. 페이지 분할과 기록 출력은 `travelCardPages.test.mjs`와 `travelCardRecord.test.mjs`에서, 여행 카드의 PNG·크롭·배율·입력 오류·사진 실패·후속 후보는 `apps/web/tests/fixtures/travelCardRendering.html`에서 확인한다. 실제 목록·편집 화면과 읽기 응답을 연결한 `travelCardEditor.html`·`travelCardEditor.tsx`는 Playwright의 `browser_run_code_unsafe`에 `travelCardFlow.mjs`를 전달해 확인한다. `travelCardNavigation.mjs`는 상세 날짜 전환, 선택한 PNG 전달, 계정 전환과 드래그 후 뒤로가기를 검증한다. `travelCardZoom.mjs`는 실제 두 손가락 터치, 취소 뒤 재조작, 사진별 배율 보존·교체, 크롭과 PNG 픽셀 일치·저장 전달을 확인한다. 각 검증은 별도 브라우저 컨텍스트와 테스트 사진을 쓰며 네이티브 경계 대체 검증과 실제 iOS 시트 검증을 구분한다.

## 여행 영상과 결산

- `MyRouteHistoryPage.tsx`의 추억 만들기에서 여행 영상을 선택한다. `TravelMemoryDialog.tsx`는 목록에서는 여행 전체, 일차 상세에서는 현재 DAY로 연다. 상단 여행 결산에서는 연도나 월을 고른다.
- `services/travelVideoHistory.ts`는 여행 상세의 소유자를 확인한다. 결산은 서버 계정과 현재 사용자가 일치할 때 기록을 마지막 페이지까지 읽는다. `models/travelVideo.ts`는 방문이 있는 완료 일차를 날짜별로 선별한다. 월을 걸친 여행은 해당 월의 일차만 담는다. 계정이 바뀌면 진행 중인 조회 결과를 버리고 편집기를 닫는다.
- `TravelVideoEditor.tsx`는 여행 전체와 각 DAY의 임시 편집본을 따로 유지한다. 최대 8장의 사진을 골라 순서를 바꾸거나 앨범 사진으로 교체한다. 사진을 따로 올리거나 방문 기록을 수정하지 않는다. 제목·한 줄 기록, 지도·방문 장소·통계 표시를 조절할 수 있다.
- 모바일 세로 화면에서는 `TravelVideoPhotos.tsx`의 ‘여행 사진’을 눌러 같은 높이의 후보 목록을 연다. 사진을 고르거나 ‘돌아가기’를 누르면 순서 편집으로 돌아온다. 선택한 사진은 56×56px로 표시한다. 한 줄을 넘으면 터치로 가로 스크롤하고 화살표로 순서를 바꾼다. `travelVideoFlow.mjs`에서 탭 높이, 사진 제거·재선택과 8장일 때의 가로 스크롤을 확인한다.
- `services/travelVideoRenderer.ts`와 `services/video/`가 Replay, Magazine, Cinematic, Film Diary의 미리보기와 저장 영상을 그린다. 월간·연간은 방문 횟수와 사진을 차례로 공개하는 Replay로, 여행과 DAY는 Magazine으로 시작한다. 지도는 최대 여섯 곳을 이은 방문 순서이며 강원 경계는 근사치다. 강원 근거리 일정은 시군 경계와 핀을 함께 확대한다. 인증 사진이 한 장도 없으면 장소 대표 사진을 자동으로 채운다. 사진 탭에서 대표 사진을 추가하거나 해제할 수 있고 읽지 못한 사진은 생략한다. 개발 기록의 가상 사진은 `devHistorySeed.ts`에서 장소별로 연결한 관광공사 대표 사진을 사용한다. 영상용 관광공사 사진은 `routeImage.service.ts`에서 허용된 경로만 읽는다. 기본 길이는 사진이 없으면 8초, 1~3장은 각각 10·12·14초다. 4장부터 여행과 DAY는 15초, 월간은 20초, 연간은 25초다. `services/video/mapTiming.ts`에서 지도 길이를 한 곳은 3초, 두 곳부터 여섯 곳까지는 5~6.8초로 정한다. 마지막 1초는 전체 경로를 보여 준다. `travelVideoPlaybackDuration`은 사진 장면을 줄이지 않고 지도에 필요한 시간을 더해 전체 길이를 초 단위로 올린다. Replay는 지도 표시 여부와 관계없이 사진 한 장에 전환 포함 최소 1.4초를 배정한다. Cinematic은 분할 화면의 각 사진 아래에 해당 장소를 표시하고, Magazine은 사진이 없어도 표지와 방문 목록, 뒷표지의 지면 구성을 유지한다. 미리보기는 최대 60fps, 저장은 30fps를 목표로 한다.
- `TravelMusicPanel.tsx`는 기본 무음과 스타일별 추천을 포함한 내장곡 6개, 내 음악(최대 5분·20MB)을 제공한다. 파일은 기기에서만 읽는다. 곡을 고르면 영상과 함께 처음부터 미리 듣는다. 음악이 있는 미리보기는 오디오 시계에 맞춰 진행한다. 앱 복귀 시 재생 중이던 음악의 재개를 시도하고, 계속 막히면 일시 정지한다. `TravelVideoEditor.tsx`는 무음·곡·음량·시작점을 ‘음악 적용’으로 확정할 때만 저장용 초안을 변경한다. 취소하거나 음악 탭을 떠나면 기존 설정과 생성 파일을 유지한다. `travelVideoMusic.ts`는 미리보기와 저장에 같은 시작점·음량을 적용하고 짧은 곡을 반복한 뒤 마지막 1초간 음량을 줄인다. 음원은 48kHz로 읽는다. 음악이 있는 영상은 오디오 256kbps를 요청하고 MediaRecorder로 720×1280 화면과 소리를 함께 녹화하며 지원하지 않는 환경에서는 오류를 표시한다.
- `useTravelVideoOutput.ts`와 `services/travelVideoExport.ts`는 기기에서 영상을 만든다. 무음은 WebCodecs H.264는 1080×1920, 720×1280 순으로 시도하고 지원 환경에서는 MediaRecorder를 이용한다. 일반 웹은 WebM도 허용한다. 생성과 저장·공유를 구분하며 편집을 재개하면 이전 출력 파일은 비운다. 앱 전송은 [WebView 브리지](account-platform-flows.md)를 참조한다.
- `apps/web/tests/travelVideo*.test.mjs`에서 기간 경계, 세션, 사진 연결, 장면 표시, 인코딩 취소를 검증한다. `tests/fixtures/travelVideoFlow.mjs`는 Playwright의 격리된 Chromium에서 `travelCardEditor.html`의 테스트 기록으로 DAY 전환, 편집, 취소·재시도, MP4 재생과 결산을 검사한다. 운영 계정을 사용하지 않는다.

### 여행 영상 내장 음원

2026년 12월 24일 Free Music Archive의 각 곡 페이지에서 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)과 AI 생성 여부가 No로 표시된 것을 확인했다. 아래 시작점부터 60초를 잘라 평균 음량을 약 -21.7 LUFS로 맞추고 양 끝을 페이드 처리했다. 앱의 내장곡 선택 버튼은 장르나 분위기를 표시한다. 시작점 0초는 편집본의 시작이다. 디코딩한 곡 길이와 영상에 쓰는 구간을 함께 표시하고, 영상보다 짧으면 반복을 안내한다.

| 앱 표시명 | 파일 | 아티스트 | 원곡 | 원본 시작점 |
| --- | --- | --- | --- | --- |
| 하우스 | departure.m4a | HoliznaCC0 | [Drama](https://freemusicarchive.org/music/holiznacc0/power-pop/drama/) | 8.26초 |
| 보사노바 | coast.m4a | Lao Ban | [ウニInst](https://freemusicarchive.org/music/lao-ban/single/inst/) | 10.26초 |
| 몽환적 | moments.m4a | HoliznaCC0 | [Internal Panic](https://freemusicarchive.org/music/holiznacc0/waves-of-nostalgia-2/internal-panic/) | 16.52초 |
| 펑키 | funky.m4a | HoliznaCC0 | [Make Funk](https://freemusicarchive.org/music/holiznacc0/bassic/make-funk/) | 0초 |
| 피아노 | afternoon.m4a | HoliznaCC0 | [Drifting Piano](https://freemusicarchive.org/music/holiznacc0/background-music/drifting-piano/) | 8.02초 |
| 재즈힙합 | again.m4a | HoliznaCC0 | [No One Is Perfect](https://freemusicarchive.org/music/holiznacc0/be-happy-with-who-you-are/no-one-is-perfect/) | 10.58초 |

## 공유 루트와 찜

하단 탭은 ‘둘러보기’, 공개 여행 목록 제목은 ‘다른 사람의 여행’이다. ‘좋아요한 여행’은 둘러보기 하트에서 `/liked-routes`, 마이에서 `/liked-routes?from=me`로 연다. 로그인한 사용자만 목록을 조회하며, 상단 뒤로가기와 활성 탭은 진입 위치를 따른다. 둘러보기 정렬과 필터는 세션 중 유지하고 좋아요 목록과 분리한다. 뒤로 돌아오면 같은 방문 기록과 조회 조건에서만 이전 스크롤 위치를 복원한다. 이전 주소 `/me/liked-routes`는 마이에서 연 경로로 연결한다.

강원 모드에서는 공개 목록 두 쿼리 모두 `routeRegions.ts`의 `getPublicRegionWhere`로 대표 지역을 제한한다. 개인 여행과 기존 찜은 다른 지역도 유지한다.

- `/shared-route`는 비로그인 상태에서도 진입한다. `apps/web/src/pages/SharedRoutePage.tsx`가 지역·필터 조건에 따라 목록 페이지와 상세를 가져온다. 필터와 찜 상태는 `apps/web/src/features/shared-route/`, 내 정보의 찜한 목록은 `apps/web/src/features/shared-route/pages/LikedSharedRoutePage.tsx`에서 찾는다.
- 공유·찜 카드의 `SharedRouteCover.tsx`는 목록 쿼리에서 받은 장소 사진(`stops.place.imageUrl`) 중 한 장을 보여주고 사진 수 버튼으로 넘긴다. 기간 필터는 실제 여행 일수를 사용하며 4일 이상은 묶어서 표시한다.
- `SharedRouteCard.tsx`는 사진·작성자·제목과 카드 여백을 누르면 상세를 연다. 좋아요, 사진 넘기기, 장소·태그 필터, 펼치기는 각각 따로 동작한다. `apps/web/tests/fixtures/sharedRouteCardFlow.mjs`에서 모바일 터치로 상세 열기와 사진 넘기기, 태그 펼치기를 확인하고 사진 위에서 목록을 스크롤한다.
- `SharedRouteOverview.tsx`에서 전체 동선을 보고 지도나 일차별 상세를 연다. `SharedRouteImport.tsx`와 지도의 가져오기는 방문한 장소만 원래 순서로 전달한다. 같은 여행이라도 선택한 일차와 출발지, 장소 순서가 다르면 이전 초안을 자동으로 복원하지 않는다. 복사본의 `item.id`는 원본 방문 기록 ID일 수 있어 편집 요청에는 `item.place.id`를 쓴다.
- 서버 목록과 상세의 공개 범위 및 사용자 차단 조건은 `apps/api/src/modules/routes/routeQuery.service.ts`, 공유 공개와 찜·저장 처리는 `apps/api/src/modules/routes/routeSocial.service.ts`에서 확인한다. 공개 설정이나 차단 조건을 바꾸면 목록뿐 아니라 ID를 통한 상세와 찜한 목록에도 같은 규칙이 적용되는지 확인한다.
- 상세 조회, 좋아요·저장 변경과 복사는 `routeAccess.ts`의 접근 조건을 공유한다. 좋아요·저장 변경은 권한 확인과 집계를 함께 저장하고, 저장 목록은 현재 보이지 않는 루트를 제외한다.
- 공개 목록·상세·찜에서 장소 핀과 방문 상태는 유지하고, `route.resolver.ts`가 방문 인증 위도·경도·정확도를 공개 응답에서 제외한다. `shared-route-by-id.graphql`도 해당 필드를 요청하지 않는다. 소유자의 내 루트는 인증 정보와 원래 출발지를 사용한다.
- 내 루트의 DAY 상세에서 공유를 누르면 `ShareRouteDialog.tsx`가 DAY별 공개 출발지를 확인한다. 지도 편집값은 대화상자에만 보관하고 최종 동의 때 `shareRoute`에 보낸다. 서버는 공개 상태와 공개 출발지를 함께 저장하며, 이전 공유 루트에 공개 출발지 값이 없으면 기존 출발지를 표시한다.
- `useSharedRouteLike.ts`는 찜 요청 전에 목록·상세 캐시를 갱신한다. 수정 시 공유 목록, 상세, 내 정보의 찜 목록에 표시가 일치하는지와 요청 실패 시 원복을 확인한다. 공유 루트로 일정 만들기를 선택하면 `SharedRoutePage.tsx`가 원본을 바탕으로 편집용 일정을 만들어 `RouteCheckoutModal`에 넘긴다. 이 흐름을 바꾸면 저장할 때 원본 루트가 변경되지 않는지 확인한다.
