package com.fintech.demo.support;

import com.fintech.demo.support.CodeTraceMap.Entry;
import com.fintech.demo.support.CodeTraceMap.Ref;
import com.fintech.demo.support.CodeTraceMap.Trace;
import com.fintech.demo.support.CodeTraceMap.TracePath;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;

import java.lang.annotation.Annotation;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 【職責】TRACE-001 單元層：用反射確認 code-trace.json 指到的 {@code 類別#方法} 真的存在、入口註解與 JSON 一致。
 * <p>【技巧】每個方法只收「服務名」：只驗證套件前綴屬於該服務的格子，與 {@code entry.service} 等於該服務的入口；
 * 所有不符一次收集後才 fail，訊息列出全部漂移點，改名時一次修完。
 * Kafka 註解以類別名稱反射讀取，testFixtures 不必依賴 spring-kafka。
 * <p>【概念】前端只信這份 JSON；後端改方法名而沒同步改 JSON，hover 就會指到不存在的程式——這裡在 {@code gradlew check} 擋下。
 */
public final class CodeTraceAssertions {

    private static final Pattern REF_FORMAT =
            Pattern.compile("^com\\.fintech\\.demo\\.[a-z]+(\\.[a-z][a-zA-Z0-9]*)*\\.[A-Z][A-Za-z0-9]*#[a-z][A-Za-z0-9]*$");
    private static final Set<String> KINDS = Set.of("HTTP", "KAFKA", "SCHEDULED");
    private static final String KAFKA_LISTENER = "org.springframework.kafka.annotation.KafkaListener";

    private CodeTraceAssertions() {
    }

    /**
     * 【職責】格式檢查（不需載入類別，任何模組跑結果都一樣）。
     * <p>【技巧】檢查：說明非空、至少一條路徑、ref 格式、入口種類與必填欄位、第一格分層＝入口種類、入口服務＝第一格所屬服務；
     * 另檢查 {@code entries}／{@code methods} 中文字典與實際用到的入口／格子一一對應。
     */
    public static void assertWellFormed(CodeTraceMap map) {
        List<String> problems = new ArrayList<>();
        for (Map.Entry<String, Trace> e : map.traces().entrySet()) {
            String key = e.getKey();
            Trace t = e.getValue();
            if (t.zh() == null || t.zh().isBlank()) {
                problems.add(key + ": zh is blank");
            }
            if (t.paths() == null || t.paths().isEmpty()) {
                problems.add(key + ": no paths");
                continue;
            }
            for (int i = 0; i < t.paths().size(); i++) {
                checkPathShape(key + ".paths[" + i + "]", t.paths().get(i), problems);
            }
        }
        checkGlossary(map, problems);
        assertThat(problems).as("code-trace.json format (%s)", map.source()).isEmpty();
    }

    /**
     * 【職責】tooltip 逐格中文說明：用到的入口／類別#方法都要有說明，字典裡也不能留沒用到的。
     * <p>【概念】沒說明的格子在畫面上只剩類別名，看的人得自己翻程式；孤兒說明則代表改名後忘了清，兩種都擋。
     */
    private static void checkGlossary(CodeTraceMap map, List<String> problems) {
        Set<String> usedEntries = new LinkedHashSet<>();
        Set<String> usedMethods = new LinkedHashSet<>();
        map.traces().values().forEach(t -> t.paths().forEach(p -> {
            if (p.entry() != null && KINDS.contains(p.entry().kind())) {
                usedEntries.add(CodeTraceMap.entryKey(p.entry()));
            }
            if (p.chain() != null) {
                usedMethods.addAll(p.chain());
            }
        }));
        usedEntries.stream().filter(k -> isBlank(map.entries().get(k)))
                .forEach(k -> problems.add("entries: missing zh for '" + k + "'"));
        usedMethods.stream().filter(r -> isBlank(map.methods().get(r)))
                .forEach(r -> problems.add("methods: missing zh for '" + r + "'"));
        map.entries().keySet().stream().filter(k -> !usedEntries.contains(k))
                .forEach(k -> problems.add("entries: unused key '" + k + "'"));
        map.methods().keySet().stream().filter(r -> !usedMethods.contains(r))
                .forEach(r -> problems.add("methods: unused key '" + r + "'"));
    }

    private static void checkPathShape(String where, TracePath p, List<String> problems) {
        Entry entry = p.entry();
        if (entry == null || !KINDS.contains(entry.kind())) {
            problems.add(where + ": entry.kind must be one of " + KINDS);
            return;
        }
        switch (entry.kind()) {
            case "HTTP" -> {
                if (isBlank(entry.method()) || isBlank(entry.path())) {
                    problems.add(where + ": HTTP entry needs method + path");
                }
            }
            case "KAFKA" -> {
                if (isBlank(entry.topic())) {
                    problems.add(where + ": KAFKA entry needs topic");
                }
            }
            default -> {
                if (isBlank(entry.property())) {
                    problems.add(where + ": SCHEDULED entry needs property");
                }
            }
        }
        if (p.chain() == null || p.chain().isEmpty()) {
            problems.add(where + ": chain is empty");
            return;
        }
        for (String ref : p.chain()) {
            if (!REF_FORMAT.matcher(ref).matches()) {
                problems.add(where + ": bad ref format '" + ref + "' (want com.fintech.demo.<svc>...Class#method)");
            }
        }
        if (!REF_FORMAT.matcher(p.chain().get(0)).matches()) {
            return;
        }
        Ref first = Ref.parse(p.chain().get(0));
        String wantLayer = CodeTraceMap.expectedFirstLayer(entry.kind());
        if (!first.layer().equals(wantLayer)) {
            problems.add(where + ": " + entry.kind() + " entry must start at a " + wantLayer + ", got " + first);
        }
        if (!first.service().equals(entry.service())) {
            problems.add(where + ": entry.service=" + entry.service() + " but first hop belongs to " + first.service());
        }
    }

    /**
     * 【職責】該服務的每一格都能載入類別、且有同名方法。
     * <p>【技巧】同時找 public（含介面方法，例如 Feign client）與本類別宣告的方法。
     */
    public static void assertModuleRefsResolve(CodeTraceMap map, String service) {
        String prefix = CodeTraceMap.packagePrefixOf(service);
        Set<String> refs = new LinkedHashSet<>();
        map.traces().values().forEach(t -> t.paths().forEach(p -> p.chain().stream()
                .filter(r -> r.startsWith(prefix))
                .forEach(refs::add)));
        assertThat(refs).as("%s should own at least one ref in code-trace.json", service).isNotEmpty();

        List<String> problems = new ArrayList<>();
        for (String raw : refs) {
            Ref ref = Ref.parse(raw);
            Class<?> cls = loadOrNull(ref.className());
            if (cls == null) {
                problems.add(raw + ": class not found");
            } else if (methodsNamed(cls, ref.method()).isEmpty()) {
                problems.add(raw + ": method not found on " + cls.getSimpleName());
            }
        }
        assertThat(problems).as("refs of %s must exist (%s)", service, map.source()).isEmpty();
    }

    /**
     * 【職責】該服務的入口註解與 JSON 一致。
     * <p>【技巧】HTTP：合併類別層＋方法層 {@code @RequestMapping}（含 @PostMapping 等組合註解）比對 HTTP 方法與路徑；
     * SCHEDULED：{@code @Scheduled(cron)} 必須是 {@code ${property}} 佔位；KAFKA：{@code @KafkaListener.topics} 含 topic。
     */
    public static void assertModuleEntryAnnotations(CodeTraceMap map, String service) {
        List<String> problems = new ArrayList<>();
        map.traces().forEach((key, t) -> {
            for (int i = 0; i < t.paths().size(); i++) {
                TracePath p = t.paths().get(i);
                if (service.equals(p.entry().service())) {
                    checkEntryAnnotation(key + ".paths[" + i + "]", p, problems);
                }
            }
        });
        assertThat(problems).as("entry annotations of %s (%s)", service, map.source()).isEmpty();
    }

    private static void checkEntryAnnotation(String where, TracePath p, List<String> problems) {
        Entry entry = p.entry();
        Ref first = Ref.parse(p.chain().get(0));
        Class<?> cls = loadOrNull(first.className());
        if (cls == null) {
            problems.add(where + ": class not found " + first.className());
            return;
        }
        List<Method> candidates = methodsNamed(cls, first.method());
        boolean ok = switch (entry.kind()) {
            case "HTTP" -> candidates.stream().anyMatch(m -> httpMatches(cls, m, entry));
            case "SCHEDULED" -> candidates.stream().anyMatch(m -> scheduledMatches(m, entry.property()));
            case "KAFKA" -> candidates.stream().anyMatch(m -> kafkaTopics(m).contains(entry.topic()));
            default -> false;
        };
        if (!ok) {
            problems.add(where + ": " + first + " is not annotated as " + describe(entry));
        }
    }

    private static boolean httpMatches(Class<?> cls, Method m, Entry entry) {
        RequestMapping onMethod = AnnotatedElementUtils.findMergedAnnotation(m, RequestMapping.class);
        if (onMethod == null) {
            return false;
        }
        RequestMapping onClass = AnnotatedElementUtils.findMergedAnnotation(cls, RequestMapping.class);
        List<String> prefixes = onClass == null || onClass.path().length == 0 ? List.of("") : List.of(onClass.path());
        List<String> suffixes = onMethod.path().length == 0 ? List.of("") : List.of(onMethod.path());
        boolean pathOk = prefixes.stream().anyMatch(pre -> suffixes.stream().anyMatch(suf -> (pre + suf).equals(entry.path())));
        boolean methodOk = Arrays.stream(onMethod.method()).map(RequestMethod::name).anyMatch(entry.method()::equals);
        return pathOk && methodOk;
    }

    private static boolean scheduledMatches(Method m, String property) {
        Scheduled s = AnnotatedElementUtils.findMergedAnnotation(m, Scheduled.class);
        if (s == null) {
            return false;
        }
        String cron = s.cron();
        return cron.equals("${" + property + "}") || cron.startsWith("${" + property + ":");
    }

    private static List<String> kafkaTopics(Method m) {
        for (Annotation a : m.getAnnotations()) {
            if (a.annotationType().getName().equals(KAFKA_LISTENER)) {
                try {
                    return List.of((String[]) a.annotationType().getMethod("topics").invoke(a));
                } catch (ReflectiveOperationException e) {
                    throw new IllegalStateException("Cannot read @KafkaListener.topics on " + m, e);
                }
            }
        }
        return List.of();
    }

    private static String describe(Entry e) {
        return switch (e.kind()) {
            case "HTTP" -> e.method() + " " + e.path();
            case "KAFKA" -> "@KafkaListener(topics=" + e.topic() + ")";
            default -> "@Scheduled(cron=${" + e.property() + "})";
        };
    }

    static List<Method> methodsNamed(Class<?> cls, String name) {
        return Stream.concat(Arrays.stream(cls.getMethods()), Arrays.stream(cls.getDeclaredMethods()))
                .filter(m -> m.getName().equals(name))
                .distinct()
                .toList();
    }

    private static Class<?> loadOrNull(String className) {
        try {
            return Class.forName(className, false, Thread.currentThread().getContextClassLoader());
        } catch (ClassNotFoundException e) {
            return null;
        }
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
