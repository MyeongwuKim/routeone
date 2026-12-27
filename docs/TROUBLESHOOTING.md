# 트러블슈팅

각 사례의 검증 결과는 문제를 조사하고 수정할 당시의 기록이다. 성능 수치와 조회 건수는 각 사례에 명시한 환경에서 측정한 값이다.

## 추천 코스를 담으면 작성 중인 일정의 방문 순서가 초기화되는 문제

### 문제

철원 여행의 방문 순서를 직접 바꾼 뒤 강릉 추천 코스를 담으면, 날짜는 그대로인데 편집한 순서가 사라졌다.

### 원인

코스 전체 담기는 먼저 카트에 장소를 추가했다. 일정 만들기는 카트와 초안의 장소가 다르면 이전 편집 내용을 적용하지 않으므로, 사용자가 기존 일정을 이어갈지 선택하기 전에 순서가 초기화됐다.

### 해결

여행 날짜를 정했다면 카트를 바꾸기 전에 사용자의 선택을 받는다. 기존 일정에 추가할 때는 새 방문지만 초안에 반영한다. 직접 정한 순서가 있으면 적용본과 편집본, 실행 취소에 쓰는 이전 배치의 마지막 날에 각각 추가한다.

같은 카트에서 작성한 일정은 카트도 함께 갱신하고 이후 삭제를 카트에 반영한다. 별도 카트가 있거나 공유 루트를 복사하거나 기존 루트에 날짜를 추가하는 중이면 초안의 장소 목록으로 이어간다.

### 개선 결과

철원 세 곳의 순서를 유지한 채 그 뒤에 강릉 세 곳이 추가됐다. 새로 시작할 때는 삭제를 확인한 뒤에만 작성 중인 일정과 담은 장소를 교체한다.

### 검증

로컬 Chrome에서 코스 응답을 재생해 순서 유지와 취소, 새로 시작을 확인했다. 여섯 곳 중 한 곳을 삭제하고 새로고침한 뒤에도 다섯 곳이 남았다. 두 테스트 파일에서 중복, 편집 취소와 실행 취소, 별도 카트, 계정 변경을 포함한 11개 테스트가 통과했다.

### 관련 코드

- `apps/web/src/features/home/recommendations/homeCourseStart.ts`, `apps/web/src/features/route-checkout/models/addCourseToDraft.ts`
- `apps/web/tests/homeCourseStart.test.mjs`, `apps/web/tests/addCourseToDraft.test.mjs`

## 추천 코스에서 원본 순번 충돌과 장소 ID 병합으로 방문지 구성이 달라진 문제

### 문제

인제 코스(2384396)에서 하추마을과 인제향교, 합강정이 두 번씩 표시되어 지도 동선이 같은 지점을 오갔다.

중복 정리 후 대한민국 구석구석의 여행코스 검색 결과와 다시 비교했다. 마실에서 6개 코스에는 방문지가 하나씩 더 있었고, 강릉의 2개 코스에는 하나씩 적었다.

### 원인

TourAPI 반복정보를 한 번에 받아도, 5개씩 두 번 받아도 같은 9개 항목이 왔다. 기존 처리는 대체 ID로 겹친 한 쌍만 합쳐 8개가 남았다.

철원 등 6개 코스는 현재 방문지가 여러 순번에 반복되고 그중 한 순번에 구석구석에 없는 장소도 있었다. ID별 중복을 합쳐도 다른 ID인 장소는 남았다. 반대로 강릉에서는 오죽헌과 시립박물관의 원본 ID가 달라도 같은 장소 상세 ID로 연결하면서 두 방문을 하나로 합쳤다.

### 해결

코스별로 원본 순번을 따라 ID를 보정하고 같은 ID의 사진과 설명을 첫 방문에 모았다. ID가 없는 항목은 개별로 남겼다. 방문 번호를 다시 매기고 상세 캐시 키에 버전을 추가했다.

추가 대조한 6개 코스에 한해 원본 ID·이름과 순번 충돌, 다른 순번의 반복을 모두 확인하고 이전 항목을 제외한다. 강릉 두 코스는 원본 ID로 두 방문을 구분하되 상세 조회와 지도 좌표는 공유한다. 방문지명은 코스별로 확인한 원본명 또는 현재 상세명이 대조 당시와 같을 때 보정한다.

### 개선 결과

최초 중복 정리로 강원 144개 코스 중 8개에서 중복 18건이 빠졌고 인제는 5곳이 남았다. 후속 보정으로 철원(2569802)은 토교저수지·고석정·순담계곡 3곳이 남고, 강릉(2385664·2390089)은 두 방문의 순번과 설명이 분리됐다. 동일한 장소 ID는 기존 장바구니에서 한 번만 담긴다.

### 검증

기존 순번·중복 관련 테스트 4개와 후속 보정 전 실패한 회귀 테스트 3개가 통과했다. 2026-12-26에 구석구석에서 144개 제목을 검색하고 TourAPI 원본 683행을 재생했다. 상세를 확인한 143개 코스 647건의 한국어 방문지명·순서·개수가 일치했다. 검색되지 않은 2987565는 기존 7건을 유지했다. 장소 상세명이 없는 22개 코스 27건은 방문지 목록에 남겼고 좌표 일치 여부는 검증하지 않았다.

### 관련 코드

- `apps/web/src/lib/tourCourseStopOverrides.ts`
- `apps/web/src/lib/tourCourseDetailTitles.ts`
- `apps/web/src/features/home/recommendations/useHomeRecommendations.ts`
- `apps/web/tests/homeRecommendations.test.mjs`

## 추천 코스 목록을 받은 뒤에도 방문지 검증 때문에 카드 표시가 지연된 문제

### 문제

사용자가 홈에서 ‘코스 더 보기’를 누른 뒤 오래 기다려야 한다고 제보했다. 강원 전체를 선택한 로컬 Chrome에서 목록 응답은 60ms 만에 도착했지만 다음 카드가 나타나기까지는 약 6초가 걸렸다.

### 원인

코스를 일정에 담으려면 모든 방문지를 지도에 연결할 수 있어야 한다. 기존에는 목록 API가 한 페이지로 보낸 코스를 4개씩 묶어 검증했다. 각 묶음 안에서는 동시에 처리했지만, 페이지의 마지막 묶음이 끝나야 앞에서 통과한 코스까지 화면에 표시했다.

### 해결

동시에 검증하는 코스는 최대 4개로 유지하고, 화면에 결과를 내보내는 단위를 후보 8개로 줄였다. 원본 페이지 번호와 페이지 안에서 다음에 확인할 위치를 함께 저장해 통과한 코스가 하나도 없어도 남은 후보부터 이어서 확인한다.

카드를 표시한 뒤에는 다음 한 묶음만 미리 조회한다. 준비 중에 사용자가 버튼을 누르면 진행 중인 요청을 공유해 중복 조회를 막는다.

### 개선 결과

같은 지역에서 첫 목록이 뜨자마자 버튼을 누르면 약 0.8~0.9초, 다음 묶음이 준비된 뒤에는 약 25ms 후에 카드가 나타났다. 한 번에 표시하는 후보 수가 달라졌으므로 이 수치는 버튼을 누른 뒤 다음 카드가 보이기까지의 시간에 한정된다.

### 검증

당시 Playwright로 로컬 Chrome의 390×844 화면에서 카드 위치 유지와 중복 요청 여부를 확인했다. 회귀 테스트에서는 첫 묶음 전체가 제외돼도 같은 페이지의 다음 후보로 이어지고 원본 순서가 유지됐다. 운영 기기의 응답 시간은 측정하지 않았다.

### 관련 코드

- [`apps/web/src/features/home/recommendations/homeRecommendations.ts`](../apps/web/src/features/home/recommendations/homeRecommendations.ts)
- [`apps/web/src/features/home/recommendations/useHomeRecommendations.ts`](../apps/web/src/features/home/recommendations/useHomeRecommendations.ts)
- [`apps/web/tests/homeRecommendations.test.mjs`](../apps/web/tests/homeRecommendations.test.mjs)
- 관련 커밋 `4f77fb8`

## 자동 일정에서 식당이 연달아 배치되고 이동시간 반영 후 식사 시간이 어긋난 문제

### 문제

오전 9시부터 오후 6시까지 관광지 3곳과 식당 2곳을 넣은 테스트 일정에서 두 식당이 12시 24분과 13시 42분에 연달아 배치됐다. 차량 이동시간을 반영하면 점심시간을 놓치는 경우도 있었다.

### 원인

각 식당의 도착 시각을 따로 평가해 직전 식사와 같은 시간대에 또 식사하는지 판단하지 못했다. 차량 경로를 조회한 뒤에도 기존 순서대로 도착 시각만 갱신했다.

### 해결

자동 배치에서 이미 사용한 식사 시간대와 남은 방문지를 함께 고려했다. 차량 이동시간을 반영한 뒤에는 식당 방문이 식사 시간대를 벗어나거나, 같은 끼니에 두 번 배치되거나, 다른 식당에 바로 이어지는 경우를 식사 충돌로 센다.

충돌이 있으면 식당 한 곳의 위치를 바꿔 가며 이동시간을 추정한다. 종료 시각 초과와 영업시간 위반을 늘리지 않으면서 충돌을 줄이는 후보 중 충돌이 가장 적은 순서를 고른다. 동률이면 더 일찍 끝나는 순서를 택한다. 이 후보 하나만 차량 경로 API로 확인한다. 외부 요청을 줄이기 위해 출발지와 도착지가 각각 같은 구간의 이동시간은 재사용한다. 식사 충돌이 줄고 종료 시각 초과와 영업시간 위반이 늘지 않을 때만 순서를 바꾼다.

### 개선 결과

같은 테스트에서 두 식당 사이에 관광지가 들어가 두 번째 식사 시각이 15시 20분으로 바뀌었다. 저녁까지 대기 시간을 강제로 넣지 않으므로 이 경우에는 여전히 시간 조정 안내가 표시된다.

### 검증

일정 생성 테스트로 식당만 남았을 때도 장소가 누락되지 않는지 확인했다. 모의 차량 경로를 사용한 테스트에서는 대안 조회가 실패하거나 종료 시각을 1분 초과하면 원래 순서를 유지했다. 사용자가 직접 되돌린 순서도 보존했다. 실제 도로의 이동시간 오차는 검증 범위에 포함하지 않았다.

### 관련 코드

- [`apps/web/src/features/route-checkout/utils/routePlanBuilder.ts`](../apps/web/src/features/route-checkout/utils/routePlanBuilder.ts)
- [`apps/web/src/features/route-checkout/utils/routeDrivingReview.ts`](../apps/web/src/features/route-checkout/utils/routeDrivingReview.ts)
- [`apps/web/src/features/route-checkout/hooks/useRoutePlanDrivingTimes.ts`](../apps/web/src/features/route-checkout/hooks/useRoutePlanDrivingTimes.ts)
- [`apps/web/tests/routePlanBuilder.test.mjs`](../apps/web/tests/routePlanBuilder.test.mjs)
- [`apps/web/tests/routeResultEditor.test.mjs`](../apps/web/tests/routeResultEditor.test.mjs)
- 관련 커밋 `553b241`

## 저장 응답 유실 후 일정이 중복 생성될 위험과 요청 멱등성

### 문제

서버가 일정을 저장한 직후 응답이 유실되는 상황을 테스트했다. 기기에는 작성 중인 일정을 임시 보관한 초안이 남아 있어 재시도를 새 저장으로 처리하면 같은 일정이 중복되거나 날짜 충돌이 발생할 수 있다.

### 원인

클라이언트는 응답만으로 저장 전 실패와 저장 후 응답 유실을 구분할 수 없다. 요청 ID를 재사용하더라도 화면 재진입 시 이동시간이 자동 갱신되면 전송 본문이 달라져 서버가 다른 입력으로 판단한다.

### 해결

웹은 최초 요청 ID와 본문을 초안에 함께 보관한다. 이동시간만 자동 갱신됐다면 최초 본문을 다시 보내고 사용자가 날짜·장소·순서·체류시간을 수정하면 새 ID를 발급한다. 재시도에서는 웹의 날짜 중복 검사를 건너뛴다. 첫 요청으로 저장된 일정이 자기 자신과 충돌해 서버에 결과를 확인할 기회가 사라질 수 있기 때문이다.

서버는 일정과 요청 이력을 한 트랜잭션에 저장한다. 계정과 요청 ID의 조합에 고유 제약을 걸어 동시 요청도 같은 이력을 두 번 저장할 수 없게 했다. 이력이 있으면 입력을 일정한 형식으로 정리해 계산한 해시로 내용이 같은지 확인한다. 입력이 다르면 요청을 거부한다. 입력이 일치하고 원래 일정이 남아 있으면 그 일정을 반환한다. 이렇게 같은 요청을 반복해도 일정이 추가로 생기지 않는 성질을 멱등성이라고 한다.

### 개선 결과

테스트에서 같은 요청을 두 번 보내도 저장된 일정은 하나였고 반환된 일정 ID도 같았다. 재시도까지 실패하면 초안과 담은 장소가 남고 성공을 확인한 뒤에만 정리됐다.

### 검증

웹 테스트에서 응답 유실 후 화면 재진입과 직접 편집을 구분했다. API는 메모리 DB에서 일차별 출발지 배열의 입력 순서만 바꾸면 같은 일정으로 처리하고 실제 출발지를 바꾸면 거부하는지 확인했다. 일차별 출발지가 없는 과거 요청의 해시도 호환됐다.

### 관련 코드

- [`apps/web/src/features/route-checkout/hooks/useRouteCheckoutSave.ts`](../apps/web/src/features/route-checkout/hooks/useRouteCheckoutSave.ts)
- [`apps/web/src/api/routeCheckoutApi.ts`](../apps/web/src/api/routeCheckoutApi.ts)
- [`apps/api/src/modules/routes/routeCommand.service.ts`](../apps/api/src/modules/routes/routeCommand.service.ts)
- [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma)
- [`apps/web/tests/routeCheckoutDraftLifecycle.test.mjs`](../apps/web/tests/routeCheckoutDraftLifecycle.test.mjs)
- [`apps/web/tests/routeCheckoutApi.test.mjs`](../apps/web/tests/routeCheckoutApi.test.mjs)
- [`apps/api/tests/routeDayStartLocation.test.mjs`](../apps/api/tests/routeDayStartLocation.test.mjs)
- 관련 커밋 `73cd712`, `466a654`, `20267ac`

## 전국 코스 수집 실패가 개별 지역 추천까지 중단시킨 문제

### 문제

사용자가 제공한 Cloud Run 로그에서 한국관광공사 여행 코스 API의 첫 페이지 요청이 약 10초 뒤 시간 초과로 종료됐다. 같은 시점에 지역 추천도 열리지 않았지만 로컬에서는 원본을 조회할 수 있었다.

### 원인

서버 인스턴스마다 전국 코스를 끝까지 수집해야 지역별 목록을 만들 수 있었다. 새 인스턴스에는 이전 결과가 없어 첫 페이지 실패가 모든 지역에 영향을 줬다. 최초 네트워크 시간 초과의 원인은 확정하지 못했다.

지역별 조회로 바꾼 뒤에도 개발 서버에서 첫 페이지 요청의 시간 초과가 확인됐다. 기존 구현에서는 보관한 결과의 유효 기간이 지나면 갱신 요청이 실패한 뒤에야 이전 결과를 반환했다. 이 때문에 이미 보여 줄 코스가 있어도 같은 지역과 페이지를 요청한 사용자가 모두 갱신을 기다렸다.

### 해결

선택한 지역의 요청 페이지만 최대 50건씩 조회한다. 서버 인스턴스마다 지역과 페이지 번호를 키로 사용해 진행 중인 조회와 성공한 결과를 구분해 보관한다. 첫 조회에서는 같은 키로 들어온 요청이 진행 중인 조회를 함께 기다린다. 성공한 결과는 1시간 동안 재사용한다. 이후에는 직전 결과를 즉시 반환하고 같은 키의 갱신 작업 하나만 백그라운드에서 실행한다. 갱신된 결과는 다음 조회부터 사용한다.

일시적인 연결 오류에만 재시도하며, 느린 응답을 더 기다릴 수 있도록 시도당 제한을 4초에서 8초로 늘리고, 첫 조회의 총 대기 시간을 제한하기 위해 페이지 전체 제한은 10초로 유지했다. 최초 요청을 포함해 최대 3회 시도한다. 갱신에 실패하면 기존 캐시를 1분 연장해 연속 재요청을 줄인다.

### 개선 결과

모의 API에서 다음 페이지 조회가 실패해도 이미 받은 페이지를 다시 요청하지 않았다. 캐시가 남아 있는 지역은 갱신 실패 중에도 이전 목록을 반환했다. 최초 조회에 실패한 지역에는 대체할 캐시가 없다.

### 검증

네트워크 응답을 모의해 동시 요청의 재시도 공유, 갱신 실패와 시간 제한을 확인했다. 갱신 응답을 보류한 상태에서 두 요청이 모두 직전 결과를 받는지, 실패 후 1분이 지나면 다시 갱신하고 다음 조회가 새 결과를 받는지 확인했다. 변경 후 Cloud Run에서 같은 장애가 얼마나 줄었는지는 측정하지 않았다.

### 관련 코드

- [`apps/api/src/modules/home-tour-courses/tourCourseSource.ts`](../apps/api/src/modules/home-tour-courses/tourCourseSource.ts)
- [`apps/api/src/modules/home-tour-courses/tourCourseIndex.service.ts`](../apps/api/src/modules/home-tour-courses/tourCourseIndex.service.ts)
- [`apps/api/tests/homeTourCourseRecovery.test.mjs`](../apps/api/tests/homeTourCourseRecovery.test.mjs)
- [`apps/api/tests/tourCourseSource.test.mjs`](../apps/api/tests/tourCourseSource.test.mjs)
- 관련 커밋 `21733d7`, `3c2fb5f`

## 지역 코드로 조회하면 행정 경계 안의 추천 코스가 누락되는 문제

### 문제

당시 로컬에서 관광공사 API에 강릉 지역 코드를 지정하면 추천 코스가 한 건도 나오지 않았다. 강원 전체를 조회해도 8건만 반환됐다.

### 원인

코드 검색에서 빠진 코스는 대표 좌표가 지역 안에 있어도 서버의 후속 필터에 도달하지 못했다. 개별 코스가 원본 검색에서 제외된 이유까지는 확인되지 않았다.

### 해결

선택한 행정구역을 감싸는 원을 계산해 위치 기반 검색으로 후보를 확보했다. 원 안에는 인접 시군도 포함되므로 대표 좌표가 선택한 행정 경계 안에 있는지 다시 검사한다. 다음 페이지가 있는지는 원 안에서 검색된 전체 건수로 판단한다. 현재 페이지가 인접 시군의 코스로만 채워져도 이후 페이지에 선택한 지역의 코스가 남아 있을 수 있기 때문이다.

### 개선 결과

당시 관광공사 응답을 사용한 로컬 비교에서 강릉은 0건에서 14건으로, 강원 전체는 8건에서 50건으로 늘었다. 위치 기반 조회 수치는 첫 페이지에서 행정 경계를 통과한 결과이며 앱에서 방문지 검증까지 마친 카드 수와는 다르다.

### 검증

API 테스트에서는 모의 응답으로 인접 지역 제외, 빈 페이지 이후 탐색, 여러 지역 선택 시 캐시 재사용을 확인했다. 외부 API의 현재 코스 수는 다시 측정하지 않았다.

### 관련 코드

- [`apps/api/src/modules/home-tour-courses/tourCourseRegions.ts`](../apps/api/src/modules/home-tour-courses/tourCourseRegions.ts)
- [`apps/api/src/modules/home-tour-courses/tourCourseSource.ts`](../apps/api/src/modules/home-tour-courses/tourCourseSource.ts)
- [`apps/api/src/modules/home-tour-courses/tourCourseIndex.service.ts`](../apps/api/src/modules/home-tour-courses/tourCourseIndex.service.ts)
- [`apps/api/tests/homeTourCourseIndex.test.mjs`](../apps/api/tests/homeTourCourseIndex.test.mjs)
- 관련 커밋 `21733d7`

## 계정 전환 후 이전 방문 요청의 지연 응답이 새 세션에 반영될 위험

### 문제

방문지에 다녀왔음을 사진으로 인증하는 도중 계정을 바꾸는 상황을 테스트했다. 이전 요청이 뒤늦게 완료되면 새 계정의 캐시와 입력창을 바꾸거나 진행 중인 작업의 잠금을 풀 수 있었다.

### 원인

위치 확인, 사진 선택, 업로드가 차례로 끝나는 사이에 로그인 상태가 바뀔 수 있다. 요청 시작과 종료 시점의 토큰만 비교하면 같은 토큰으로 다시 로그인한 경우를 구분할 수 없다.

### 해결

요청을 시작할 때 로그인 세션을 식별할 토큰과 세션 변경 횟수를 함께 기록한다. 같은 토큰으로 다시 로그인해도 변경 횟수가 달라진다. 후속 요청을 보내거나 성공 결과를 반영하거나 실패한 변경을 되돌리기 전에 두 값이 모두 일치하는지 확인한다.

방문 저장 중에는 별도의 알림 동기화가 중간 상태를 덮어쓰지 않도록 잠금을 건다. 계정 전환으로 잠금이 초기화될 때마다 번호를 바꾼다. 요청이 끝나면 시작할 때와 번호가 같은 경우에만 잠금을 해제한다. 이 때문에 이전 요청이 늦게 끝나도 새 세션의 잠금은 유지된다.

### 개선 결과

테스트에서 계정 전환 후 이전 업로드 결과로 재전송이 시작되지 않았고 새 세션의 진행 상태도 유지됐다. 서버에 이미 접수된 작업을 취소하는 기능까지 제공하지는 않는다.

### 검증

웹 테스트에서 위치·사진·업로드 응답을 지연시킨 뒤 계정을 바꿨다. 늦은 성공과 실패, 같은 토큰으로 재로그인한 경우, 네이티브와 브라우저 저장소에서 세션 변경을 알린 경우를 확인했다.

### 관련 코드

- [`apps/web/src/lib/authToken.ts`](../apps/web/src/lib/authToken.ts)
- [`apps/web/src/features/my-route/hooks/useRouteStopVisitMutation.ts`](../apps/web/src/features/my-route/hooks/useRouteStopVisitMutation.ts)
- [`apps/web/src/features/my-route/services/routeVisitArrivalTransition.ts`](../apps/web/src/features/my-route/services/routeVisitArrivalTransition.ts)
- [`apps/web/src/features/my-route/services/routeArrivalTransitionLock.ts`](../apps/web/src/features/my-route/services/routeArrivalTransitionLock.ts)
- [`apps/web/tests/routeStopVisitMutation.test.mjs`](../apps/web/tests/routeStopVisitMutation.test.mjs)
- 관련 커밋 `20267ac`

## 방문 취소 시 루트와 사진의 공개 범위가 부분 저장될 위험

### 문제

마실에서는 방문지를 순서대로 묶은 여행 일정을 루트라고 한다. 완료 후 공개한 루트에서 방문을 취소해 여행이 다시 진행 중이 되면 루트가 비공개로 바뀐다. 이때 사진의 공개 범위가 그대로 남거나, 여행 완료 후 회고를 권하는 알림이 남을 위험을 테스트에서 점검했다.

### 원인

방문 상태, 루트 공개 범위, 사진이 상속한 공개 범위와 회고 알림은 서로 다른 데이터에 저장된다. 앞선 쓰기가 확정된 뒤 후속 작업이 실패하면 일부만 바뀐다. 재시도할 때 공개에서 비공개로 바뀌는 순간만 검사하면 이미 비공개인 기록은 복구되지 않는다.

### 해결

방문 변경과 연관 데이터 정리를 한 트랜잭션에 묶어 어느 단계에서 실패해도 앞선 변경까지 되돌린다. 고유 제약 위반이나 쓰기 충돌·교착 상태가 발생하면 트랜잭션 전체를 처음부터 다시 실행한다. 최초 실행을 포함해 최대 4회 시도한다.

재처리할 때는 현재 상태를 기준으로 정리한다. 루트가 비공개이면 사진에 복사해 둔 루트 공개 범위를 맞추되, 사용자가 사진별로 선택한 공개 동의는 변경하지 않는다. 비공개 여행도 완료될 수 있으므로 회고 알림은 여행이 미완료일 때만 지운다.

### 개선 결과

테스트에서 정리 단계가 실패하면 방문 상태까지 함께 롤백됐다. 부분 저장된 기록을 재처리해도 사진별 명시적 공개 동의와 완료한 비공개 여행의 유효한 회고 알림은 그대로 남았다.

### 검증

메모리 DB에서 사진 갱신 실패, 알림 삭제 실패, 쓰기 충돌을 각각 모의했다. 재시도 후 다른 사용자의 사진 조회 결과도 검사했다. 실제 MongoDB의 동시 부하 상황은 검증 범위에서 제외했다.

### 관련 코드

- [`apps/api/src/modules/routes/route.shared.ts`](../apps/api/src/modules/routes/route.shared.ts)
- [`apps/api/src/modules/routes/routeVisit.service.ts`](../apps/api/src/modules/routes/routeVisit.service.ts)
- [`apps/api/src/lib/transaction.ts`](../apps/api/src/lib/transaction.ts)
- [`apps/api/tests/routeProgressPrivacy.test.mjs`](../apps/api/tests/routeProgressPrivacy.test.mjs)
- [`apps/api/tests/helpers/routeMemoryDatabase.mjs`](../apps/api/tests/helpers/routeMemoryDatabase.mjs)
- 관련 커밋 `20267ac`

## iOS Debug 빌드에 Release 바이너리가 섞여 링크와 앱 실행이 실패한 문제

### 문제

로컬 iOS 실행 중 Xcode가 종료 코드 65를 반환했다. iPhone 16 Pro 시뮬레이터를 선택하는 단계는 통과했지만 앱 설치 전 링크 단계에서 `RCTPackagerConnection`과 `Sealable` 등 arm64 심볼을 찾지 못했다. React Core만 복구한 뒤 빌드는 성공했지만 Expo가 네이티브 뷰를 등록할 때 앱이 종료됐다.

### 원인

로컬 iOS 의존성 폴더(`Pods`)에 기록된 빌드 구성과 실제 바이너리의 구성이 달랐다. React Native와 Expo의 빌드 스크립트는 이 기록을 보고 개발용(Debug)과 배포용(Release) 바이너리의 교체 여부를 결정한다. React Native 0.85.3은 구성 기록이 없으면 Debug로 간주하고, Expo는 기록에 Debug라고 적혀 있어 교체를 건너뛰었다. 실제로는 React Core와 의존성, Expo 모듈 6개가 Release용이었다. 기록과 파일이 처음 어긋난 경위는 확인되지 않았다.

### 해결

시뮬레이터용 React 바이너리를 Release 아카이브와 대조한 뒤 로컬 Pods의 구성 기록을 실제 상태에 맞췄다. React Core를 교체한 뒤에도 실행 중 충돌이 남아 React Native 의존성과 Expo 모듈까지 공식 스크립트로 Debug 구성에 맞췄다.

### 개선 결과

시뮬레이터와 기존 앱 데이터를 초기화하지 않고 새 빌드로 홈 화면에 진입할 수 있었다.

### 검증

Codex가 기존 빌드 실패 당시와 동일한 워크스페이스, 스킴, 시뮬레이터로 `xcodebuild`를 실행해 라이브러리 교체와 `BUILD SUCCEEDED`를 확인했다. 기존 앱에 덮어 설치한 뒤 재실행해 홈 진입을 확인했다. 검증 범위는 해당 시뮬레이터와 로컬 Pods 구성에 한정된다.

### 관련 코드

- [`apps/native/scripts/run-ios-local.mjs`](../apps/native/scripts/run-ios-local.mjs)
- React Native 0.85.3 설치본의 `apps/native/node_modules/react-native/scripts/replace-rncore-version.js`에서 Debug 구성 교체 조건을 확인할 수 있다.

## 추천 코스 목록에서 열지 않은 코스의 방문지까지 조회한 문제

### 문제

강원 전체 코스를 검증하던 중 관광공사 상세 API가 HTTP 429를 반환했다. 개발 서버에서 별도로 관측한 코스 목록 요청의 10초 시간 초과와 같은 원인인지는 확인되지 않았다.

### 원인

목록에서 지도에 표시할 수 없는 코스를 제외하려고 코스별 방문 순서와 각 장소의 좌표를 조회했다. 8개씩 나눠도 다음 묶음을 미리 검증했고, 화면 근처의 카드는 소개와 거리·시간도 요청했다. 코스 목록을 한 번 받아도 사용자가 열지 않은 코스 수에 따라 상세 요청이 늘어났다.

### 해결

카드는 목록 응답의 제목과 대표 사진을 사용한다. 원본 페이지 번호와 페이지 안의 위치를 유지해 더 보기에서 이어 표시한다. 기존에 일부 코스가 제외된 저장 목록은 새 캐시 키와 분리했다. 선택한 코스에서만 방문지를 조회하며 같은 장소 ID의 결과를 재사용한다.

### 개선 결과

목록은 방문지 응답을 기다리지 않고 표시된다. 방문지를 확인할 수 없는 코스도 목록에 보이며 상세 화면에서 누락을 안내하고 전체 담기를 제한한다. 테마 필터는 코스 제목을 기준으로 동작한다.

### 검증

원본 순서와 다음 위치, 빈 페이지 건너뛰기, 실패와 취소 처리를 단위 테스트로 확인했다. 모의 응답을 사용한 모바일 브라우저에서 목록과 더 보기의 관광공사 상세 요청은 0건이었다. 실제 관광공사 호출 한도와 개발 서버의 시간 초과 재발 여부는 검증하지 않았다.

### 관련 코드

- [추천 목록 페이지 처리](../apps/web/src/features/home/recommendations/homeRecommendations.ts)
- [목록과 선택 코스의 상세 조회](../apps/web/src/features/home/recommendations/useHomeRecommendations.ts)

## 추천 코스에 남아 있는 이전 장소 ID로 상세 조회가 비는 문제

### 문제

강원 추천 144개 코스에서 중복을 제외한 장소 ID 449개를 조회했다. 이 중 36개는 관광공사 공통 상세 요청이 성공했지만 반환된 항목이 없었다. 국토정중앙천문대는 한 코스에서 ID가 비어 있는 항목과 이전 ID가 있는 항목이 함께 나왔다.

### 원인

코스의 방문 순서에 쓰인 ID와 현재 같은 방문지의 상세 조회에 사용할 수 있는 ID가 다른 사례가 있었다. ID 변경 사유는 확인하지 못했다. 오죽헌처럼 한 코스에 예전 항목과 현재 조회 가능한 항목이 함께 있으면 단순히 ID만 교체할 때 같은 장소가 두 번 표시된다.

### 해결

관광공사 코스 원문과 현재 조회되는 주소·시설 설명을 비교해 확인한 10곳을 [방문지 ID 대응표](../apps/web/src/lib/tourCourseStopOverrides.ts)에 기록했다. 예를 들어 철원 캠핑장은 근북면 유곡로 545, 인제 하추마을은 인제읍 하추로 187, 강릉 갈골한과 명인의 집은 사천면 중앙서로 62를 대조했다. 여러 시설을 포함하는 척산온천지구는 특정 온천장에 연결하지 않았다.

코스 상세에서 원본 ID와 방문지 이름을 함께 확인한 뒤 대체 ID로 조회한다. ID가 아예 없는 천문대는 확인한 코스에서만 보완한다. 대체로 겹치는 항목은 첫 방문 순서에 서로 다른 설명을 보존한다.

### 개선 결과

조회 당시 자료에 대응표를 적용하면 전체 방문지의 위치를 확인할 수 있는 코스는 102개에서 117개로 늘어난다. 목록에 표시되는 144개 코스의 수는 그대로다. 남은 방문지를 자동 검색하지 않으며, 관광공사에서 ID나 이름이 바뀌면 재확인이 필요하다.

### 검증

수집한 공개 목록과 방문지 응답으로 적용 전후를 계산했다. 단위 테스트로 이름이 다른 장소의 오연결 방지, 천문대 예외 범위, 대체 시 설명·사진 보존과 재방문 처리를 확인했다. 실제 기기의 여행 진행 및 도착 인증은 검증하지 않았다.

## 추천 코스 카드를 옆으로 밀다가 세로 스크롤에 입력이 끊긴 문제

### 문제

홈 추천 코스 표지에서 손가락을 처음에 위로 20~30px 움직인 뒤 옆으로 120px 밀면 카드가 넘어가지 않았다.

### 원인

Chrome에서 세로 스크롤을 시작하면 `pointercancel`이 발생했다. 이때 카드 드래그 기록을 지워 이후의 가로 이동과 손을 뗀 위치를 판정할 수 없었다.

### 해결

터치 입력은 Touch 이벤트로 손을 뗄 때까지 추적한다. 세로 이동이 40px 이상이고 가로 이동의 1.4배를 넘으면 세로 스크롤로 확정한다. 가로 전환이 확정된 경우에만 60px 이내의 스크롤 변위를 보정한다.

### 개선 결과

같은 입력에서 좌우로 한 장씩 넘어갔다. 세로로 55px 먼저 스크롤한 뒤 가로로 120px 이동했을 때는 카드가 유지됐다.

### 검증

390×844 Chrome 모바일 환경에서 모의 코스와 터치 입력으로 확인했다. 세로 스크롤 후 상세를 열고 돌아왔을 때 카드 번호와 스크롤 위치가 유지됐다. 방향 판정과 짧은 스와이프는 단위 테스트로 확인했다.

### 관련 코드

- `apps/web/src/features/home/recommendations/HomeCourseStack.tsx`
- `apps/web/src/features/home/recommendations/homeCourseSwipe.ts`
- `apps/web/tests/homeCourseSwipe.test.mjs`

## 개별 장소 조회를 상세로 미룬 뒤 추천 코스 표지가 비는 문제

### 문제

강원 전체 첫 8개 코스의 표지와 목록 카드에 모두 기본 아이콘이 나타났다.

### 원인

목록에서 장소별 상세 조회를 제거하면서 코스 구성에 포함된 사진까지 사용하지 않게 됐다. 첫 8개 코스의 목록 응답에는 대표사진 주소가 없었지만 각 코스의 `detailInfo2` 응답에는 방문지 사진이 있었다.

### 해결

공식 사진이 없는 카드나 사진 로딩에 실패한 카드에서만 코스 구성을 조회한다. 방문 순서대로 `subdetailimg`를 확인하고, 표시할 수 없는 사진은 건너뛴다. 목록과 상세는 코스 ID별로 같은 쿼리를 사용한다. 구성 요청은 한 번에 두 건까지 허용하고, 대기 중 취소된 요청은 전송 전에 제외한다.

### 개선 결과

강원 첫 8개 코스의 사진이 모두 표시됐다. 목록에서 개별 장소 상세 요청은 없었고 첫 코스를 열 때 구성 정보를 다시 요청하지 않았다.

### 검증

모바일 Chrome에서 저장해 둔 강원 목록 응답과 실제 관광공사 구성·이미지 응답을 사용했다. 개발 모드 첫 렌더링에서 취소된 요청 두 건이 전송되는 것을 확인해, 요청 순서가 왔을 때 취소 여부를 확인하도록 조정했다. 재검증에서 구성 요청은 총 8건, 동시 최대 2건이었다. 모바일·데스크톱 모의 목록에서는 첫 8개 중 공식 사진이 있는 한 건을 제외한 7건, 더 보기 후 8건을 추가 조회했다.

### 관련 코드

- `apps/web/src/features/home/recommendations/useHomeRecommendations.ts`
- `apps/web/src/lib/visitKoreaTourApi.ts`
- `apps/web/tests/homeRecommendations.test.mjs`

## 둘러보기 카드를 누를 때 상세 영역이 줄고 세로 스크롤이 멈추는 문제

### 문제

사진이나 작성자를 눌러도 상세가 열리지 않는 경우가 있었다. 긴 목록에서는 사진 위에서 위로 쓸어 올려도 목록이 움직이지 않았다.

### 원인

제목 버튼의 `::after`가 카드 전체를 덮도록 배치돼 있었다. 버튼을 누르면 공통 `scale` 효과로 절대 위치의 기준이 카드에서 버튼으로 바뀌었다. 터치 시작 시 폭이 348px이던 영역이 클릭 시점에는 약 75px로 줄어 사진이 클릭을 받았다.

제목과 버튼에 적용한 말줄임 스타일의 `overflow: hidden`은 스크롤 컨테이너를 만든다. 여기에 전역 `overscroll-behavior: none`이 적용돼 카드 위에서 시작한 스크롤이 목록에 전달되지 않았다.

### 해결

상세 버튼에서만 눌림 배율을 제거했다. 클릭 영역은 장식 아이콘 위, 개별 동작 버튼 아래에 두었다. 말줄임은 제목 안의 텍스트 요소로 옮겨 스크롤 전달 경로에서 제외했다.

### 개선 결과

사진·작성자·여백을 누르면 상세가 열리고, 사진 위에서 세로로 쓸면 상세가 열리지 않고 목록이 이동했다.

### 검증

모의 API와 Playwright의 모바일 Chrome 환경에서 수정 전 실패한 상세 열기와 스크롤 테스트가 수정 후 통과했다. 사진 넘기기와 태그 펼치기도 확인했다. 실제 iOS WebView는 확인하지 않았다.

### 관련 코드

- `apps/web/src/features/shared-route/components/SharedRouteCard.tsx`
- `apps/web/src/index.css`
- `apps/web/tests/fixtures/sharedRouteCardFlow.mjs`

## 지도에서 장소 조회 하나가 실패하면 목록 전체가 사라지는 문제

### 문제

원주 지도에서 Tour API가 HTTP 500을 반환했을 때 장소 수가 0곳으로 표시되고 외부 오류 응답이 화면에 그대로 노출됐다.

### 원인

관광지와 음식점의 여러 페이지를 분류명·혼잡도 조회와 함께 `Promise.all`로 처리했다. 한 요청이 실패하면 다른 요청의 결과도 화면에 반영되지 않았다. 지도와 목록은 예외 메시지를 그대로 표시했다.

### 해결

지역·날짜·언어별로 요청을 종류와 페이지 단위로 나눴다. 각 요청은 실패하면 한 번 더 시도하고 성공한 응답은 메모리에서 5분간 재사용한다. 이전 장소 데이터에는 페이지 번호가 없어 실패한 분류의 장소만 ID로 대조해 보충한다. 일부 요청이 실패하면 사용자가 다시 시도할 수 있게 안내하고 기존 정상 스냅샷은 유지한다.

### 개선 결과

음식점 조회만 실패해도 이미 받은 관광지가 남았다. 재시도로 음식점까지 불러오면 안내가 사라졌다.

### 검증

Playwright의 격리된 Chrome에서 모의 지도 SDK와 원주 장소 응답으로 전체 실패, 부분 실패, 복구를 확인했다. 자동 테스트에서는 관광지 두 번째 페이지만 실패시켜 재요청 범위와 기존 장소 보충을 검증했다. 실제 iOS 앱에서 외부 장애를 재현하지는 않았다.

### 관련 코드

- `apps/web/src/features/home/homeAttractionRequests.ts`
- `apps/web/src/features/home/useHomeAttractionData.ts`
- `apps/web/src/lib/visitKoreaTourApi.ts`
- `apps/web/src/pages/HomePage.tsx`
- `apps/web/tests/homeAttractionModel.test.mjs`

## 하단 팝업이 열릴 때 자동 포커스로 바깥 대화상자가 스크롤되는 문제

### 문제

추천 코스를 다시 담을 때 선택 창이 위쪽에 나타난 뒤 아래로 튄다는 제보가 있었다. 모바일 Chrome에서 진입 프레임을 확인하니 바깥 대화상자의 스크롤 위치가 패널 높이만큼 이동했다가 0으로 돌아왔다.

### 원인

패널은 화면 아래에서 시작해 위로 이동한다. 이때 `showModal()`이 패널 안에 초점을 맞추면 브라우저가 초점 대상을 보이도록 스크롤할 수 있다. `overflow: hidden`은 스크롤 막대를 숨기지만 이 자동 스크롤은 허용한다.

### 해결

공통 `BottomSheet`에서 바깥 대화상자에 `overflow: clip`을 적용하고 제목에 `preventScroll` 옵션으로 초점을 맞춘다. 긴 내용은 패널 안에서 스크롤한다.

### 개선 결과

390×844 화면에서 추천 코스 담기 팝업의 바깥 스크롤 최댓값이 344px에서 0px로 줄었다. 장소 편집 팝업이 열리는 도중 닫기 버튼으로 초점을 옮겨도 패널이 아래로 되돌아가지 않았다.

### 검증

Playwright로 모의 데이터와 실제 컴포넌트를 사용해 추천 코스 담기, 장소 편집, 구간 장소 추가, 가져올 일정 선택, 둘러보기 필터의 진입 위치를 프레임별로 확인했다. 실제 iOS WebView는 확인하지 않았다.

### 관련 코드

- `apps/web/src/components/feedback/BottomSheet.tsx`
- `apps/web/src/features/home/recommendations/CourseDraftSheet.tsx`
- `apps/web/src/features/route-checkout/components/cart-steps/RouteDayDialogs.tsx`

## PR에서 독립적인 검사가 한 Linux 러너에 몰리는 문제

### 문제

[PR #3의 기존 실행](https://github.com/MyeongwuKim/routeone/actions/runs/52131882886)에서 Swift는 34초에 끝났지만 Linux 검사는 136초가 걸렸다. 첫 작업 생성부터 최종 게이트 완료까지 151초가 걸렸다.

### 원인

Node의 동시 실행 수 2는 각 테스트 그룹 안에서만 적용됐다. 그룹과 빌드는 순차 실행되어 API 검사가 웹 테스트 종료를 기다렸고 Chromium 설치도 전체 검사 시작을 지연시켰다.

### 해결

Linux 작업을 두 개로 분리했다. 웹·네이티브 JS·스크립트 검사 쪽에만 Chromium을 설치하고 API·lint·빌드 쪽에서만 Prisma를 준비하고 임시 MongoDB를 실행한다. WebView 번들 생성과 네이티브 타입 검사는 같은 작업에 순서대로 둔다.

### 개선 결과

두 작업을 각각 시작하고 결과를 별도 아티팩트로 보관할 수 있다. 의존성 설치가 두 러너에서 이루어지므로 총 러너 사용 시간과 PR 대기 시간은 구분해야 한다.

### 검증

로컬에서 워크플로의 게이트 셸 명령에 세 작업의 성공·실패·취소·건너뜀 조합 64개를 입력했다. 세 작업이 모두 성공한 경우에만 종료 코드가 0이었다. 실제 PR 속도는 러너 대기 시간과 캐시 상태에 따라 달라진다.

### 관련 코드

- `.github/workflows/pr-regression.yml`
- `scripts/qa.mjs`
