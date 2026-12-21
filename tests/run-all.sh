#!/bin/bash
# 分段測試：每段獨立逾時、輸出寫 log。用法：tests/run-all.sh [stage...]（預設全部，先重置資料）
cd "$(dirname "$0")"; mkdir -p logs
curl -s -m 5 http://127.0.0.1:3000/__reset >/dev/null || { echo "測試伺服器未啟動：先執行 tests/run-server.sh start"; exit 2; }
STAGES=${@:-"t1_admin_cats_products t2_customer t3_admin_orders t4_cs t5_network"}
fail=0
for s in $STAGES; do timeout 120 python3 $s.py > logs/$s.log 2>&1; rc=$?; tail -1 logs/$s.log; [ $rc -ne 0 ] && { fail=1; grep "^FAIL\|Error" logs/$s.log | head -5; }; done
exit $fail
