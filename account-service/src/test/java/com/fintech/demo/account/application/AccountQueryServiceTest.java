package com.fintech.demo.account.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 【職責】驗證讀側快取在 Redis 故障時的降級行為。
 * <p>【技巧】ObjectProvider 回傳會丟 RedisConnectionFailureException 的 template，模擬本機沒開 Docker。
 * <p>【概念】evict 在帳本 commit 之後才執行；它若丟例外，order-service 會以為入帳失敗而重試，造成重複扣款。
 */
@ExtendWith(MockitoExtension.class)
class AccountQueryServiceTest {

    @Mock
    private AccountLedgerService ledgerService;

    @Mock
    private ObjectProvider<StringRedisTemplate> redisProvider;

    @Mock
    private StringRedisTemplate redis;

    /**
     * CASE ACCOUNT-CACHE-001：Given Redis 連不上，When 入帳後 evict，Then 只記 warn、不丟例外。
     */
    @Test
    void evict_whenRedisDown_shouldNotThrow() {
        when(redisProvider.getIfAvailable()).thenReturn(redis);
        when(redis.delete("account:1")).thenThrow(new RedisConnectionFailureException("Unable to connect to Redis"));
        AccountQueryService service = new AccountQueryService(ledgerService, redisProvider, new ObjectMapper(), true, 600);

        assertThatCode(() -> service.evict(1L)).doesNotThrowAnyException();
        verify(redis).delete("account:1");
    }
}
