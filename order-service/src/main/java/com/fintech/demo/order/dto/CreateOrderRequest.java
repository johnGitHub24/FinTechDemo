package com.fintech.demo.order.dto;

import com.fintech.demo.order.domain.OrderSide;
import com.fintech.demo.order.validation.ValidSymbol;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * 【職責】下單請求 DTO。
 * <p>【技巧】class + Lombok {@code @Data}（非 record）：Jackson／測試以 {@code setXxx} 組裝；Bean Validation 擋非法輸入。
 * <p>【概念】為何不用 record？Request 綁定階段需要可變；不可變訂單回應可另用 record 或本類映射後再輸出。
 * <br>規則：Properties／回應／Kafka 事件 → record；Entity／需 setXxx 的 Request → class + Lombok。
 * <p>【技巧】自訂驗證範本（由淺到深，本類各欄位即示範）：
 * <ol>
 *   <li>預設訊息：{@code clientOrderId}／{@code price} 未設 message，前端看到預設英文（如 {@code must not be blank}）。</li>
 *   <li>單一欄位直寫訊息：{@code quantity} 的 {@code @Min(value = 1, message = "數量至少 1 股")}。</li>
 *   <li>集中管理／i18n：{@code symbol} 的 {@code @NotBlank(message = "{order.symbol.required}")}，
 *       文案在 {@code src/main/resources/ValidationMessages.properties}。</li>
 *   <li>自訂規則：{@code symbol} 的 {@link ValidSymbol}（實作 {@code SymbolValidator}），新規則照這兩個檔案複製。</li>
 *   <li>改回應格式：在 {@code GlobalExceptionHandler} 調整（見該類 validation 方法）。</li>
 * </ol>
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreateOrderRequest {

    @NotBlank
    private String clientOrderId;

    @NotBlank(message = "{order.symbol.required}")
    @ValidSymbol
    private String symbol;

    @NotNull
    private OrderSide side;

    @NotNull
    @Min(value = 1, message = "數量至少 1 股")
    private Integer quantity;

    @NotNull
    @DecimalMin("0.01")
    private BigDecimal price;
}
