package com.fintech.demo.order.kafka;

import com.fintech.demo.common.event.OrderExecuteCommand;
import com.fintech.demo.order.application.TradingService;
import com.fintech.demo.order.domain.OrderStatus;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 【職責】驗證 order-events consumer 的冪等判斷：只有 PENDING 才成交。
 * <p>【技巧】Mockito 隔離 TradingService，只看「有沒有呼叫 execute」。
 * <p>【概念】與 {@code OrderEventConsumerIntegrationTest} 成對（KAFKA-001）。
 */
@Tag("unit")
@ExtendWith(MockitoExtension.class)
class OrderEventConsumerTest {

    @Mock
    TradingService tradingService;

    @InjectMocks
    OrderEventConsumer consumer;

    /**
     * CASE KAFKA-001：Given 訂單已 CANCELLED／查無 When 晚到的 order-events Then 不呼叫 execute；PENDING 才呼叫。
     */
    @Test
    void KAFKA_001_onMessage_executesOnlyPending() {
        when(tradingService.statusOf(1L, 10L)).thenReturn(Optional.of(OrderStatus.CANCELLED));
        when(tradingService.statusOf(1L, 11L)).thenReturn(Optional.empty());
        when(tradingService.statusOf(1L, 12L)).thenReturn(Optional.of(OrderStatus.PENDING));

        consumer.onMessage(new OrderExecuteCommand(10L, 1L));
        consumer.onMessage(new OrderExecuteCommand(11L, 1L));
        verify(tradingService, never()).execute(anyLong(), anyLong());

        consumer.onMessage(new OrderExecuteCommand(12L, 1L));
        verify(tradingService).execute(1L, 12L);
    }
}
