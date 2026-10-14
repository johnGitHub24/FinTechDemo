package com.fintech.demo.order.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

import java.util.regex.Pattern;

/**
 * 【職責】{@link ValidSymbol} 的實作：判斷股票代號格式是否合法。
 * <p>【技巧】{@code ConstraintValidator<註解型別, 欄位型別>}；{@code isValid} 回 false 即產生一筆違規，
 * 訊息取註解的 {@code message}。Pattern 預先編譯成常數，避免每次驗證重編。
 * 需要依值給不同訊息時，可用 {@code ctx.disableDefaultConstraintViolation()} 再
 * {@code ctx.buildConstraintViolationWithTemplate("...").addConstraintViolation()}。
 * <p>【概念】允許小寫：{@code TradingService} 會轉大寫存檔，驗證層只擋「格式」不擋「寫法」。
 * 在 Spring 內由 {@code SpringConstraintValidatorFactory} 建立，必要時可注入 Bean（如查標的白名單）。
 */
public class SymbolValidator implements ConstraintValidator<ValidSymbol, String> {

    private static final Pattern SYMBOL = Pattern.compile("^[A-Za-z]{1,5}$");

    @Override
    public boolean isValid(String value, ConstraintValidatorContext ctx) {
        if (value == null || value.isBlank()) {
            return true;
        }
        return SYMBOL.matcher(value).matches();
    }
}
