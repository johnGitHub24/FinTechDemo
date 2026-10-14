package com.fintech.demo.order.dto;

import com.fintech.demo.order.domain.OrderSide;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 【職責】單元測試 CreateOrderRequest 的 Bean Validation，與 ORDER HTTP Case 成對。
 * <p>【技巧】純 Validator（無 Spring 容器）。
 * <p>【概念】進 MockMvc 前先鎖住 DTO 規則，失敗成本更低。
 */
@Tag("unit")
class CreateOrderRequestValidationTest {

    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void init() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void close() {
        factory.close();
    }

    private CreateOrderRequest valid() {
        CreateOrderRequest request = new CreateOrderRequest();
        request.setClientOrderId("fixture-order-001");
        request.setSymbol("AAPL");
        request.setSide(OrderSide.BUY);
        request.setQuantity(1);
        request.setPrice(new BigDecimal("150.00"));
        return request;
    }

    /**
     * CASE ORDER-001：合法請求無違規。
     */
    @Test
    void ORDER_001_validRequest_hasNoViolations() {
        assertThat(validator.validate(valid())).isEmpty();
    }

    /**
     * CASE ORDER-003：缺必填（clientOrderId）有違規。
     */
    @Test
    void ORDER_003_missingClientOrderId_hasViolation() {
        CreateOrderRequest request = valid();
        request.setClientOrderId(null);
        Set<ConstraintViolation<CreateOrderRequest>> violations = validator.validate(request);
        assertThat(violations).anyMatch(v -> v.getPropertyPath().toString().equals("clientOrderId"));
    }

    /**
     * CASE ORDER-004：quantity &lt; 1 有違規，訊息為欄位直寫的自訂文案。
     */
    @Test
    void ORDER_004_invalidQuantity_hasViolation() {
        CreateOrderRequest request = valid();
        request.setQuantity(0);
        Set<ConstraintViolation<CreateOrderRequest>> violations = validator.validate(request);
        assertThat(violations).anyMatch(v -> v.getPropertyPath().toString().equals("quantity")
                && v.getMessage().equals("數量至少 1 股"));
    }

    /**
     * CASE ORDER-012：symbol 格式不符 {@code @ValidSymbol} 有違規，訊息取自 ValidationMessages.properties；
     * 空白只回 {@code @NotBlank} 一條，不與自訂規則重複；小寫合法（服務層轉大寫）。
     */
    @Test
    void ORDER_012_invalidSymbol_hasCustomViolation() {
        CreateOrderRequest request = valid();
        request.setSymbol("2330");
        Set<ConstraintViolation<CreateOrderRequest>> violations = validator.validate(request);
        assertThat(violations).singleElement().satisfies(v -> {
            assertThat(v.getPropertyPath().toString()).isEqualTo("symbol");
            assertThat(v.getMessage()).isEqualTo("股票代號須為 1～5 個英文字母");
        });

        request.setSymbol(" ");
        assertThat(validator.validate(request)).singleElement()
                .satisfies(v -> assertThat(v.getMessage()).isEqualTo("請輸入股票代號"));

        request.setSymbol("aapl");
        assertThat(validator.validate(request)).isEmpty();
    }
}
