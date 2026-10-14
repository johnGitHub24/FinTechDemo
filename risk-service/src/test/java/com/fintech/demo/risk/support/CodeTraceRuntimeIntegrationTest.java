package com.fintech.demo.risk.support;

import com.fintech.demo.support.CodeTraceMap;
import com.fintech.demo.support.CodeTraceRuntimeAssertions;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/**
 * 【職責】TRACE-001（risk-service 整合層）：對照表裡 risk 的 Controller 方法執行期真的有路由。
 * <p>【技巧】指名 {@code requestMappingHandlerMapping} 取實際路由。
 * <p>【概念】與 {@link CodeTraceMapTest} 成對；Bean 沒被掃到、路由被改都會在這裡失敗。
 */
@Tag("integration")
@SpringBootTest
class CodeTraceRuntimeIntegrationTest {

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMapping;

    /**
     * CASE TRACE-001：Given 完整 risk-service context When 比對對照表 Then RiskController#check 有路由。
     */
    @Test
    void TRACE_001_controllersAreRouted() {
        CodeTraceRuntimeAssertions.assertModuleControllersMapped(CodeTraceMap.load(), "risk-service", handlerMapping);
    }
}
