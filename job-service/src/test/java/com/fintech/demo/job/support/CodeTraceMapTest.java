package com.fintech.demo.job.support;

import com.fintech.demo.support.CodeTraceAssertions;
import com.fintech.demo.support.CodeTraceMap;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/**
 * 【職責】TRACE-001（job-service 單元層）：CANCELLED 的 job-service 排程路徑（CancelStaleOrdersJob → RemoteJobTriggerService）不漂移。
 * <p>【技巧】反射檢查 job 的格子存在，且 {@code CancelStaleOrdersJob#run} 的 {@code @Scheduled(cron)} 正是 JSON 寫的 property。
 * <p>【概念】同一條路徑後半段（order 的 InternalJobController）由 order-service 的 TRACE-001 驗證。
 */
@Tag("unit")
class CodeTraceMapTest {

    private static final String SERVICE = "job-service";

    /**
     * CASE TRACE-001：Given code-trace.json When 檢查 job 的程式參照與排程註解 Then 全部一致。
     */
    @Test
    void TRACE_001_jobRefsAndScheduleMatchCode() {
        CodeTraceMap map = CodeTraceMap.load();

        CodeTraceAssertions.assertWellFormed(map);
        CodeTraceAssertions.assertModuleRefsResolve(map, SERVICE);
        CodeTraceAssertions.assertModuleEntryAnnotations(map, SERVICE);
    }
}
