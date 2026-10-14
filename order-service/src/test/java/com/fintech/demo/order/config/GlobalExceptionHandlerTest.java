package com.fintech.demo.order.config;

import com.fintech.demo.order.infrastructure.OrderEntity;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 【職責】驗證 GlobalExceptionHandler 把樂觀鎖衝突映成 409。
 * <p>【技巧】直接 new handler 呼叫方法，不起 Spring context。
 * <p>【概念】與 {@code OrderConcurrencyIntegrationTest} 成對：這裡證明「映射規則」，整合層證明「真的會撞到」。
 */
@Tag("unit")
class GlobalExceptionHandlerTest {

    /**
     * CASE ORDER-011：Given JPA {@code @Version} 衝突 When 交給 handler Then 409 且訊息提示重新整理。
     */
    @Test
    void ORDER_011_optimisticLock_mapsTo409() {
        ResponseEntity<Map<String, String>> resp = new GlobalExceptionHandler()
                .optimisticLock(new ObjectOptimisticLockingFailureException(OrderEntity.class, 1L));

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(resp.getBody()).containsEntry("error", "order was modified concurrently, please refresh");
    }
}
