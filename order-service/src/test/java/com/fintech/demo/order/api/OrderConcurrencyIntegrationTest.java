package com.fintech.demo.order.api;

import com.fintech.demo.common.dto.RiskCheckResponse;
import com.fintech.demo.order.application.TradingService;
import com.fintech.demo.order.domain.OrderSide;
import com.fintech.demo.order.domain.OrderStatus;
import com.fintech.demo.order.infrastructure.AccountRepository;
import com.fintech.demo.order.infrastructure.OrderEntity;
import com.fintech.demo.order.infrastructure.OrderRepository;
import com.fintech.demo.order.infrastructure.UserRepository;
import com.fintech.demo.order.support.OrderIntegrationTestBase;
import com.fintech.demo.support.DemoTestFixtures;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 【職責】重現「成交 vs 取消」競態，證明 {@code @Version} 讓只有先 commit 的那筆成功。
 * <p>【技巧】風控 Mock 被呼叫時（execute 已讀到 PENDING、尚未寫回），在另一條執行緒先取消並 commit；
 * <br>execute 回來寫 ACCEPTED 時版本號已過期 → 409，扣款與持倉整筆 rollback。
 * <br>本類別不包測試交易（{@code NOT_SUPPORTED}），兩邊才是真正分開 commit；結束時刪掉自建訂單。
 * <p>【概念】與 {@code GlobalExceptionHandlerTest} 成對（ORDER-011）：單元證明映射，整合證明真的會撞到。
 */
class OrderConcurrencyIntegrationTest extends OrderIntegrationTestBase {

    @Autowired
    private TradingService tradingService;

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private UserRepository userRepository;

    /**
     * CASE ORDER-011：成交等風控時訂單被取消 → 成交回 409；訂單維持 CANCELLED、現金不變。
     */
    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void ORDER_011_executeRacesWithCancel_returns409AndKeepsCancelled() throws Exception {
        long userId = userRepository.findByUsername("trader1").orElseThrow().getId();
        BigDecimal cashBefore = accountRepository.findByUserId(userId).orElseThrow().getCashBalance();
        OrderEntity order = new OrderEntity();
        order.setUserId(userId);
        order.setClientOrderId("race-" + System.nanoTime());
        order.setSymbol("AAPL");
        order.setSide(OrderSide.BUY);
        order.setQuantity(1);
        order.setPrice(new BigDecimal("150.00"));
        order.setStatus(OrderStatus.PENDING);
        long orderId = orderRepository.save(order).getId();

        ExecutorService other = Executors.newSingleThreadExecutor();
        try {
            when(riskClient.check(any())).thenAnswer(inv -> {
                other.submit(() -> tradingService.cancel(userId, orderId)).get();
                return RiskCheckResponse.ok();
            });
            String token = loginAndGetToken(DemoTestFixtures.loadJson("auth", "AUTH-001-SUCCESS"));

            mockMvc.perform(post("/api/orders/{id}/execute", orderId)
                            .header("Authorization", bearer(token)))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.error").value("order was modified concurrently, please refresh"));

            assertThat(orderRepository.findById(orderId).orElseThrow().getStatus())
                    .isEqualTo(OrderStatus.CANCELLED);
            assertThat(accountRepository.findByUserId(userId).orElseThrow().getCashBalance())
                    .isEqualByComparingTo(cashBefore);
        } finally {
            other.shutdownNow();
            orderRepository.deleteById(orderId);
        }
    }
}
