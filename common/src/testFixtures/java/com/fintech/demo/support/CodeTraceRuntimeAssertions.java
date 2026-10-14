package com.fintech.demo.support;

import com.fintech.demo.support.CodeTraceMap.Entry;
import com.fintech.demo.support.CodeTraceMap.Ref;
import com.fintech.demo.support.CodeTraceMap.TracePath;
import org.springframework.core.env.Environment;
import org.springframework.scheduling.support.CronExpression;
import org.springframework.util.ClassUtils;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 【職責】TRACE-001 整合層：Spring 起來後，比對 code-trace.json 與「真的註冊了什麼」。
 * <p>【技巧】HTTP 入口比對 {@link RequestMappingHandlerMapping} 實際路由（含 AOP 代理後的類別，用 {@link ClassUtils#getUserClass} 還原）；
 * 該服務每個 Controller 格子都必須有實際路由（涵蓋被別的服務呼叫的 Controller，例如 InternalJobController、RiskController）；
 * 排程入口的 property 必須在 Environment 解析得到、且是合法 cron。
 * <p>【概念】單元層只看註解字面；整合層才抓得到「Bean 沒被掃到」「設定檔漏了 property」這類執行期才會壞的漂移。
 */
public final class CodeTraceRuntimeAssertions {

    private CodeTraceRuntimeAssertions() {
    }

    /** 【職責】該服務的 HTTP 入口：(HTTP 方法, 路徑) 必須由第一格的 Controller 方法處理。 */
    public static void assertHttpEntriesMapped(CodeTraceMap map, String service, RequestMappingHandlerMapping mapping) {
        Map<RequestMappingInfo, HandlerMethod> handlers = mapping.getHandlerMethods();
        List<String> problems = new ArrayList<>();
        map.traces().forEach((key, t) -> t.paths().stream()
                .filter(p -> service.equals(p.entry().service()) && "HTTP".equals(p.entry().kind()))
                .forEach(p -> {
                    Entry e = p.entry();
                    Ref first = Ref.parse(p.chain().get(0));
                    boolean mapped = handlers.entrySet().stream().anyMatch(h ->
                            refOf(h.getValue()).equals(first.toString())
                                    && h.getKey().getPatternValues().contains(e.path())
                                    && methodsOf(h.getKey()).contains(e.method()));
                    if (!mapped) {
                        problems.add(key + ": " + e.method() + " " + e.path() + " is not routed to " + first);
                    }
                }));
        assertThat(problems).as("HTTP entries of %s vs runtime routes", service).isEmpty();
    }

    /** 【職責】該服務在對照表出現的每個 Controller 方法，執行期都要有路由。 */
    public static void assertModuleControllersMapped(CodeTraceMap map, String service, RequestMappingHandlerMapping mapping) {
        String prefix = CodeTraceMap.packagePrefixOf(service);
        Set<String> controllerRefs = new LinkedHashSet<>();
        map.traces().values().forEach(t -> t.paths().forEach(p -> p.chain().stream()
                .filter(r -> r.startsWith(prefix) && "Controller".equals(Ref.parse(r).layer()))
                .forEach(controllerRefs::add)));
        Set<String> routed = new LinkedHashSet<>();
        mapping.getHandlerMethods().values().forEach(h -> routed.add(refOf(h)));

        List<String> missing = controllerRefs.stream().filter(r -> !routed.contains(r)).toList();
        assertThat(missing).as("controllers of %s referenced by code-trace.json must be routed", service).isEmpty();
    }

    /** 【職責】該服務的排程入口：property 解析得到且是合法 cron。 */
    public static void assertScheduledPropertiesResolve(CodeTraceMap map, String service, Environment env) {
        List<String> problems = new ArrayList<>();
        map.traces().forEach((key, t) -> t.paths().stream()
                .map(TracePath::entry)
                .filter(e -> service.equals(e.service()) && "SCHEDULED".equals(e.kind()))
                .forEach(e -> {
                    String cron = env.getProperty(e.property());
                    if (cron == null) {
                        problems.add(key + ": property " + e.property() + " is not set");
                    } else if (!CronExpression.isValidExpression(cron)) {
                        problems.add(key + ": " + e.property() + "='" + cron + "' is not a valid cron");
                    }
                }));
        assertThat(problems).as("scheduled entries of %s", service).isEmpty();
    }

    private static String refOf(HandlerMethod h) {
        return ClassUtils.getUserClass(h.getBeanType()).getName() + "#" + h.getMethod().getName();
    }

    private static Set<String> methodsOf(RequestMappingInfo info) {
        Set<String> out = new LinkedHashSet<>();
        for (RequestMethod m : info.getMethodsCondition().getMethods()) {
            out.add(m.name());
        }
        return out;
    }
}
