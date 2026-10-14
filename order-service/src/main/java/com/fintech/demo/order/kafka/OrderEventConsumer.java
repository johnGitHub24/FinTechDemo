package com.fintech.demo.order.kafka;

import com.fintech.demo.common.ApiConstants;
import com.fintech.demo.common.event.OrderExecuteCommand;
import com.fintech.demo.order.application.TradingService;
import com.fintech.demo.order.domain.OrderStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * 【職責】消費 order-events → 呼叫 risk／帳務編排（execute）。
 * <p>【技巧】同進程 Consumer；成交後 TradingService 再發 trade-events 給 account-service。
 * <p>【概念】Event bus 鏈式：order-events →（風控+改狀態）→ trade-events → account 入帳+清 cache。
 */
@Component
@ConditionalOnProperty(name = "fintech.kafka.enabled", havingValue = "true")
public class OrderEventConsumer {

    private static final Logger log = LoggerFactory.getLogger(OrderEventConsumer.class);

    private final TradingService tradingService;

    public OrderEventConsumer(TradingService tradingService) {
        this.tradingService = tradingService;
    }

    /**
     * 【職責】消費 order-events 並觸發訂單成交編排；訂單已不是 PENDING 就略過（KAFKA-001）。
     * <p>【技巧】先 {@code statusOf} 判斷，再呼叫 execute；查無或已是終態只記 log 並正常 ack。
     * <br>判斷與 execute 之間若被搶先改狀態，execute 的 guard／樂觀鎖會丟例外 → 重試時這裡就會略過。
     * <p>【概念】Kafka 是 at-least-once：使用者先取消、事件後到，或同一事件重送，都是正常情況；
     * <br>直接丟例外會被 DefaultErrorHandler 重試 10 次再丟棄，只會洗版 log，不會改變結果。
     */
    @KafkaListener(topics = ApiConstants.TOPIC_ORDER_EVENTS, groupId = "fintech-order")
    public void onMessage(OrderExecuteCommand command) {
        Optional<OrderStatus> status = tradingService.statusOf(command.userId(), command.orderId());
        if (status.isEmpty()) {
            log.warn("order-events skip orderId={} userId={}: order not found", command.orderId(), command.userId());
            return;
        }
        if (status.get() != OrderStatus.PENDING) {
            log.info("order-events skip orderId={}: already {}", command.orderId(), status.get());
            return;
        }
        log.info("order-events consume orderId={} userId={} → execute (risk + ledger + trade-events)",
                command.orderId(), command.userId());
        tradingService.execute(command.userId(), command.orderId());
    }
}
