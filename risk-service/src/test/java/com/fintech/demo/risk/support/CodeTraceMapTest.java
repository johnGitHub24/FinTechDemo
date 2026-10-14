package com.fintech.demo.risk.support;

import com.fintech.demo.support.CodeTraceAssertions;
import com.fintech.demo.support.CodeTraceMap;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

/**
 * 【職責】TRACE-001（risk-service 單元層）：code-trace.json 裡屬於 risk 的格子（RiskController／RiskService）都存在。
 * <p>【技巧】只反射本模組類別；risk 沒有自己的入口（由 order 經 Feign 呼叫），所以入口註解檢查會是空集合。
 * <p>【概念】跨服務的呼叫鏈由各模組各驗一段；order 改 Feign、risk 改方法名都會在各自的 check 擋下。
 */
@Tag("unit")
class CodeTraceMapTest {

    private static final String SERVICE = "risk-service";

    /**
     * CASE TRACE-001：Given code-trace.json When 檢查 risk 的程式參照 Then 類別與方法都存在。
     */
    @Test
    void TRACE_001_riskRefsMatchCode() {
        CodeTraceMap map = CodeTraceMap.load();

        CodeTraceAssertions.assertWellFormed(map);
        CodeTraceAssertions.assertModuleRefsResolve(map, SERVICE);
        CodeTraceAssertions.assertModuleEntryAnnotations(map, SERVICE);
    }
}
