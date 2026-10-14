package com.fintech.demo.order.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * 【職責】自訂 Bean Validation 註解：股票代號須為 1～5 個英文字母（AAPL、MSFT、TSLA…）。
 * <p>【技巧】自訂約束三件套（照抄即可新增其他規則）：
 * <ol>
 *   <li>{@code @Constraint(validatedBy = ...)} 指向實作類（本例 {@link SymbolValidator}）。</li>
 *   <li>{@code @Retention(RUNTIME)}：Validator 在執行期用反射讀註解，少了它規則會被靜默忽略。</li>
 *   <li>必備三屬性 {@code message／groups／payload}：規格強制，缺任一個啟動時就丟
 *       {@code ConstraintDefinitionException}。</li>
 * </ol>
 * <p>【概念】{@code message} 預設用 {@code {key}} 指向 {@code ValidationMessages.properties}，
 * 文案集中管理；使用處仍可 {@code @ValidSymbol(message = "...")} 覆寫。
 * 不檢查 null／空白，那是 {@code @NotBlank} 的職責，兩者疊用才不會對同一欄位回兩條錯誤。
 */
@Documented
@Target({ElementType.FIELD, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = SymbolValidator.class)
public @interface ValidSymbol {

    String message() default "{order.symbol.invalid}";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
