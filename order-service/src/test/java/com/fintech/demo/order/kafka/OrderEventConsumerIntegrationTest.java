package com.fintech.demo.order.kafka;

import com.fasterxml.jackson.databind.JsonNode;
import com.fintech.demo.common.dto.RiskCheckResponse;
import com.fintech.demo.common.event.OrderExecuteCommand;
import com.fintech.demo.order.application.TradingService;
import com.fintech.demo.order.domain.OrderStatus;
import com.fintech.demo.order.infrastructure.OrderRepository;
import com.fintech.demo.order.infrastructure.UserRepository;
import com.fintech.demo.order.support.OrderIntegrationTestBase;
import com.fintech.demo.support.DemoTestFixtures;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 【職責】以真實 TradingService＋H2 驗證 order-events consumer 的冪等：晚到事件不改終態。
 * <p>【技巧】測試預設 {@code fintech.kafka.enabled=false}，consumer 不是 bean；這裡手動 new 一個，
 * <br>直接呼叫 {@code onMessage}，等同 broker 投遞（不需要 Redpanda）。
 * <p>【概念】與 {@code OrderEventConsumerTest} 成對（KAFKA-001）。
 */
class OrderEventConsumerIntegrationTest extends OrderIntegrationTestBase {

    @Autowired
    private TradingService tradingService;

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private UserRepository userRepository;

    /**
     * CASE KAFKA-001：先取消再收到 order-events → 不丟例外、維持 CANCELLED；PENDING 收到 → ACCEPTED。
     */
    @Test
    void KAFKA_001_lateEventAfterCancel_isSkipped() throws Exception {
        when(riskClient.check(any())).thenReturn(RiskCheckResponse.ok());
        String token = loginAndGetToken(DemoTestFixtures.loadJson("auth", "AUTH-001-SUCCESS"));
        long userId = userRepository.findByUsername("trader1").orElseThrow().getId();
        OrderEventConsumer consumer = new OrderEventConsumer(tradingService);

        long cancelled = createPending(token, "kafka-late-" + System.nanoTime());
        mockMvc.perform(delete("/api/orders/{id}", cancelled).header("Authorization", bearer(token)))
                .andExpect(status().isOk());
        assertThatCode(() -> consumer.onMessage(new OrderExecuteCommand(cancelled, userId)))
                .doesNotThrowAnyException();
        assertThat(orderRepository.findById(cancelled).orElseThrow().getStatus()).isEqualTo(OrderStatus.CANCELLED);

        long pending = createPending(token, "kafka-ok-" + System.nanoTime());
        consumer.onMessage(new OrderExecuteCommand(pending, userId));
        assertThat(orderRepository.findById(pending).orElseThrow().getStatus()).isEqualTo(OrderStatus.ACCEPTED);
    }

    private long createPending(String token, String clientOrderId) throws Exception {
        String json = mockMvc.perform(post("/api/orders")
                        .header("Authorization", bearer(token))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(DemoTestFixtures.loadJson("order", "ORDER-001-SUCCESS")
                                .replace("fixture-order-001", clientOrderId)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode node = objectMapper.readTree(json);
        return node.get("id").asLong();
    }
}
