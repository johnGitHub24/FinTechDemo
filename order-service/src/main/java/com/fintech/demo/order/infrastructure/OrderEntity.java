package com.fintech.demo.order.infrastructure;

import com.fintech.demo.order.domain.OrderSide;
import com.fintech.demo.order.domain.OrderStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * 【職責】委託／成交歷史（前台 blotter + 後台歷史 B3）。
 * <p>【技巧】class + Lombok {@code @Getter}/{@code @Setter}（非 record、勿 {@code @Data}）：
 * <br>JPA 需要無參建構與可變欄位；{@code @Data} 的 equals／hashCode 不宜含全部欄位。
 * <p>【概念】為何不用 record？Entity 有生命週期／dirty checking，必須可變。
 * <br>規則：Properties／API 回應／Kafka 事件 → record；JPA Entity／需 setXxx 的 Request → class + Lombok。
 */
@Entity
@Table(name = "orders")
@Getter
@Setter
public class OrderEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "client_order_id", nullable = false, unique = true, length = 64)
    private String clientOrderId;

    @Column(nullable = false, length = 20)
    private String symbol;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 8)
    private OrderSide side;

    @Column(nullable = false)
    private Integer quantity;

    @Column(nullable = false, precision = 18, scale = 4)
    private BigDecimal price;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private OrderStatus status;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    /**
     * 【職責】樂觀鎖版本號；每次 UPDATE 由 Hibernate 自動 +1。
     * <p>【技巧】UPDATE 時帶 {@code WHERE version = ?}，影響 0 筆即拋
     * {@link org.springframework.orm.ObjectOptimisticLockingFailureException}，由 GlobalExceptionHandler 轉 409。
     * <p>【概念】成交（HTTP／Kafka）、取消、排程逾時取消可能同時讀到 PENDING；
     * <br>沒有版本號時兩筆都會 commit（後寫覆蓋前寫，甚至重複扣款），有版本號則只有先 commit 的那筆成功（ORDER-011）。
     */
    @Version
    private Long version;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) {
            createdAt = now;
        }
        if (updatedAt == null) {
            updatedAt = now;
        }
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }
}
