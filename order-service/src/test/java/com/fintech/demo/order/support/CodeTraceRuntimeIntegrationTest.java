package com.fintech.demo.order.support;

import com.fintech.demo.support.CodeTraceMap;
import com.fintech.demo.support.CodeTraceRuntimeAssertions;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.env.Environment;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/**
 * 【職責】TRACE-001（order-service 整合層）：code-trace.json 的入口與執行期註冊結果一致。
 * <p>【技巧】從 {@code requestMappingHandlerMapping} 取實際路由（指名 Bean，避開 actuator 另一個同型別 mapping）；
 * 排程 property 從 {@link Environment} 解析並驗證 cron 合法。
 * <p>【概念】與 {@link CodeTraceMapTest} 成對；InternalJobController 雖由 job-service 呼叫，路由仍在本服務驗證。
 */
class CodeTraceRuntimeIntegrationTest extends OrderIntegrationTestBase {

    private static final String SERVICE = "order-service";

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMapping;

    @Autowired
    private Environment environment;

    /**
     * CASE TRACE-001：Given 完整 order-service context When 比對對照表 Then HTTP 入口與 Controller 都有路由、排程 property 可解析。
     */
    @Test
    void TRACE_001_entriesMatchRuntime() {
        CodeTraceMap map = CodeTraceMap.load();

        CodeTraceRuntimeAssertions.assertHttpEntriesMapped(map, SERVICE, handlerMapping);
        CodeTraceRuntimeAssertions.assertModuleControllersMapped(map, SERVICE, handlerMapping);
        CodeTraceRuntimeAssertions.assertScheduledPropertiesResolve(map, SERVICE, environment);
    }
}
