package com.fintech.demo.job.support;

import com.fintech.demo.support.CodeTraceMap;
import com.fintech.demo.support.CodeTraceRuntimeAssertions;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;

/**
 * 【職責】TRACE-001（job-service 整合層）：排程 property 在執行期解析得到，且是合法 cron。
 * <p>【技巧】從 {@link Environment} 取值（與 {@code @Scheduled} 解析佔位符同一來源）。
 * <p>【概念】與 {@link CodeTraceMapTest} 成對；設定檔漏了 property 時 context 起不來或排程不跑，這裡直接指出是哪個 key。
 */
@Tag("integration")
@SpringBootTest
class CodeTraceRuntimeIntegrationTest {

    @Autowired
    private Environment environment;

    /**
     * CASE TRACE-001：Given 完整 job-service context When 解析排程 property Then cron 合法。
     */
    @Test
    void TRACE_001_scheduledPropertyResolves() {
        CodeTraceRuntimeAssertions.assertScheduledPropertiesResolve(CodeTraceMap.load(), "job-service", environment);
    }
}
