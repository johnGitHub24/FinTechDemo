package com.fintech.demo.order.support;

import com.fintech.demo.order.domain.OrderStatus;
import com.fintech.demo.support.CodeTraceAssertions;
import com.fintech.demo.support.CodeTraceMap;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 【職責】TRACE-001（order-service 單元層）：前台 hover 對照表 {@code frontend/public/code-trace.json} 不漂移。
 * <p>【技巧】不起 Spring context，只用反射：格式、order 的 {@code 類別#方法} 都存在、
 * HTTP／Kafka／排程入口註解與 JSON 一致；另外比對 {@link OrderStatus} 每個值都有 {@code order:<狀態>} key。
 * <p>【概念】與 {@link CodeTraceRuntimeIntegrationTest} 成對：這裡看註解字面，整合層看實際註冊的路由與設定。
 */
@Tag("unit")
class CodeTraceMapTest {

    private static final String SERVICE = "order-service";

    private final CodeTraceMap map = CodeTraceMap.load();

    /**
     * CASE TRACE-001：Given code-trace.json When 檢查格式與 order 的程式參照 Then 全部存在、入口註解一致。
     */
    @Test
    void TRACE_001_orderRefsAndEntriesMatchCode() {
        CodeTraceAssertions.assertWellFormed(map);
        CodeTraceAssertions.assertModuleRefsResolve(map, SERVICE);
        CodeTraceAssertions.assertModuleEntryAnnotations(map, SERVICE);
    }

    /**
     * CASE TRACE-001：Given OrderStatus 列舉 When 對照 {@code order:*} key Then 一一對應（新增狀態必須補 hover）。
     */
    @Test
    void TRACE_001_everyOrderStatusHasTrace() {
        Set<String> expected = Arrays.stream(OrderStatus.values())
                .map(s -> "order:" + s.name())
                .collect(Collectors.toSet());
        Set<String> actual = map.traces().keySet().stream()
                .filter(k -> k.startsWith("order:"))
                .collect(Collectors.toSet());

        assertThat(actual).as("order:* keys in %s", map.source()).isEqualTo(expected);
    }
}
