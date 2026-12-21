#!/bin/bash
# ./run-server.sh start|stop|status  （以 pidfile 管理，完全脫離終端機）
D="$(cd "$(dirname "$0")" && pwd)"; PF="$D/.server.pid"
stopit(){ if [ -f "$PF" ]; then kill "$(cat "$PF")" 2>/dev/null; rm -f "$PF"; fi; }
case "$1" in
 start) stopit; sleep 0.5; cd "$D" && setsid -f node server.mjs >"$D/server.log" 2>&1 </dev/null
        for i in $(seq 1 25); do curl -s -m 1 -o /dev/null http://127.0.0.1:3000/index.html && break; sleep 0.3; done;;
 stop) stopit;;
 status) curl -s -m 2 -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3000/index.html;;
esac
