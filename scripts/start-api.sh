#!/bin/sh
# API 컨테이너 시작점. SEARCHOPS_INLINE_WORKER 가 1·true·yes 면 큐 워커를 같은 컨테이너에서 함께 띄운다.
# 무료 호스트(Render)에는 별도 워커 서비스가 없어 화면 버튼(지금 동기화·재검수·AI 측정)이 큐에 쌓이기만 했다.
# 워커가 죽어도 API 는 살아 있어야 하므로 워커만 다시 띄우는 루프로 감싼다.
# 처리되지 못한 요청은 새벽 자동 수집(GitHub Actions)이 대신 반영하고, 1시간 넘게 대기 중이면 아침 요약이 경고한다.
flag=$(printf '%s' "${SEARCHOPS_INLINE_WORKER:-}" | tr -d ' "\r' | tr 'A-Z' 'a-z')
case "$flag" in
  1|true|yes|on)
    # 켜졌는지 로그 한 줄로 늘 보이게 한다 — 12-13 에 값이 '1' 이 아니라 조용히 꺼져 있었다.
    echo "[start-api] inline worker: on"
    (
      while true; do
        node apps/worker/dist/index.js
        echo "[start-api] worker exited with $? — restarting in 10s"
        sleep 10
      done
    ) &
    ;;
  *)
    echo "[start-api] inline worker: off (SEARCHOPS_INLINE_WORKER='${SEARCHOPS_INLINE_WORKER:-}')"
    ;;
esac
exec node apps/api/dist/index.js
