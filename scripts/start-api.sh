#!/bin/sh
# API 컨테이너 시작점. SEARCHOPS_INLINE_WORKER=1 이면 큐 워커를 같은 컨테이너에서 함께 띄운다.
# 무료 호스트(Render)에는 별도 워커 서비스가 없어 화면 버튼(지금 동기화·재검수·AI 측정)이 큐에 쌓이기만 했다.
# 워커가 죽어도 API 는 살아 있어야 하므로 워커만 다시 띄우는 루프로 감싼다.
# 처리되지 못한 요청은 새벽 자동 수집(GitHub Actions)이 대신 반영하고, 1시간 넘게 대기 중이면 아침 요약이 경고한다.
if [ "${SEARCHOPS_INLINE_WORKER:-0}" = "1" ]; then
  (
    while true; do
      node apps/worker/dist/index.js
      echo "[start-api] worker exited with $? — restarting in 10s"
      sleep 10
    done
  ) &
fi
exec node apps/api/dist/index.js
