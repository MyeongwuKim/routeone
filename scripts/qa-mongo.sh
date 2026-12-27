#!/usr/bin/env bash
# 이 실행에서 시작한 단일 노드 replica set에만 통합 검사를 연결한다.
set -euo pipefail
work=$(mktemp -d)
pid=""
container=""
cleanup() {
  if [[ -n ${pid:-} ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" || true
  fi
  if [[ -n ${container:-} ]]; then docker rm -fv "$container" >/dev/null; fi
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
if [[ ${GITHUB_ACTIONS:-} != true ]] && command -v mongod >/dev/null && command -v mongosh >/dev/null; then
  mongod --dbpath "$work" --port 27187 --bind_ip 127.0.0.1 --replSet qa --logpath "$work/server.log" &
  pid=$!
  shell=(mongosh --port 27187 --quiet --norc)
else
  container=$(docker run -d -p 127.0.0.1:27187:27187 mongo:7.0 --port 27187 --replSet qa --bind_ip_all)
  shell=(docker exec "$container" mongosh --port 27187 --quiet --norc)
fi
for attempt in {1..30}; do
  if [[ -n ${pid:-} ]] && ! kill -0 "$pid" 2>/dev/null; then
    echo "QA MongoDB 시작 실패 · 27187 포트와 mongod 설치를 확인하세요." >&2
    exit 1
  fi
  if "${shell[@]}" --eval 'quit(db.adminCommand({ping:1}).ok ? 0 : 1)' 2>/dev/null; then break; fi
  sleep 1
done
if [[ -n ${pid:-} ]]; then
  "${shell[@]}" --eval "quit(db.serverStatus().pid == $pid ? 0 : 1)"
fi
"${shell[@]}" --eval 'if (!rs.initiate({_id:"qa",members:[{_id:0,host:"localhost:27187"}]}).ok) quit(1);
  for (let i=0; i<100; i++) { if (db.hello().isWritablePrimary) quit(0); sleep(300) }
  quit(1)'
export DATABASE_URL="mongodb://127.0.0.1:27187/routeone_qa?directConnection=true"
pnpm exec prisma db push --skip-generate
export ROUTEONE_TEST_LOCAL_MONGO=1 ROUTEONE_TEST_SHARED_LOCAL_MONGO=1 ROUTEONE_QA_MONGO=1
"$@"
