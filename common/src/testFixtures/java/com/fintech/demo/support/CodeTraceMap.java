package com.fintech.demo.support;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 【職責】讀取前台 hover 呼叫鏈對照表 {@code frontend/public/code-trace.json}，提供各模組測試共用的模型。
 * <p>【技巧】自 {@code user.dir} 向上尋找專案根（與 {@link DemoTestFixtures} 相同），多模組 Gradle 各自跑測試都找得到同一份檔；
 * 類別分層與服務名都由字串規則推得（字尾、套件名），不需要載入別的模組的類別。
 * <p>【概念】一份 JSON 橫跨 order／risk／job 多個服務；每個模組只能反射自己的類別，
 * 所以各模組測試只驗證「屬於自己的那一段」，拼起來就是整份對照表（TRACE-001）。
 */
public final class CodeTraceMap {

    /** 對照表相對專案根的位置（前端 Vite public／nginx dist 都從這裡出）。 */
    public static final String RELATIVE_PATH = "frontend/public/code-trace.json";

    private static final Pattern SERVICE_OF_REF = Pattern.compile("^com\\.fintech\\.demo\\.([a-z]+)\\.");

    /**
     * 【職責】入口：誰觸發這條路徑。
     * <p>【概念】HTTP 帶 method＋path；KAFKA 帶 topic；SCHEDULED 帶 cron 的 property 名稱。
     */
    public record Entry(String kind, String service, String method, String path, String topic, String property) {
    }

    /** 【職責】一條路徑：入口＋依序呼叫的 {@code 完整類別名#方法}。 */
    public record TracePath(Entry entry, List<String> chain) {
    }

    /** 【職責】一個 key（畫面 data-trace）對應的說明與所有路徑。 */
    public record Trace(String zh, List<TracePath> paths) {
    }

    private record Root(Map<String, Trace> traces, Map<String, String> entries, Map<String, String> methods) {
    }

    /**
     * 【職責】呼叫鏈的一格。
     * <p>【技巧】{@link #layer()} 以類別名字尾判斷分層，規則與前端 {@code codeTrace.js#layerOf} 一致。
     */
    public record Ref(String className, String method) {

        /** 【職責】解析 {@code com.x.Foo#bar}；格式不對直接丟例外（由 assertWellFormed 先擋）。 */
        public static Ref parse(String ref) {
            int i = ref.indexOf('#');
            if (i <= 0 || i == ref.length() - 1) {
                throw new IllegalArgumentException("ref must be 'fqcn#method': " + ref);
            }
            return new Ref(ref.substring(0, i), ref.substring(i + 1));
        }

        public String simpleName() {
            return className.substring(className.lastIndexOf('.') + 1);
        }

        public String layer() {
            return layerOf(simpleName());
        }

        public String service() {
            return serviceOfRef(className);
        }

        @Override
        public String toString() {
            return className + "#" + method;
        }
    }

    private final Path source;
    private final Map<String, Trace> traces;
    private final Map<String, String> entries;
    private final Map<String, String> methods;

    private CodeTraceMap(Path source, Map<String, Trace> traces, Map<String, String> entries, Map<String, String> methods) {
        this.source = source;
        this.traces = traces;
        this.entries = entries == null ? Map.of() : entries;
        this.methods = methods == null ? Map.of() : methods;
    }

    /**
     * 【職責】載入專案根的 code-trace.json。
     * <p>【技巧】忽略未知欄位：前端日後加顯示用欄位不會讓後端測試誤報。
     */
    public static CodeTraceMap load() {
        Path path = resolve();
        try {
            ObjectMapper mapper = new ObjectMapper().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
            Root root = mapper.readValue(Files.readString(path), Root.class);
            if (root.traces() == null || root.traces().isEmpty()) {
                throw new IllegalStateException("code-trace.json has no traces: " + path);
            }
            return new CodeTraceMap(path, root.traces(), root.entries(), root.methods());
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read " + path, e);
        }
    }

    public Path source() {
        return source;
    }

    public Map<String, Trace> traces() {
        return traces;
    }

    /** 【職責】入口中文說明：key 為 {@link #entryKey(Entry)}。 */
    public Map<String, String> entries() {
        return entries;
    }

    /** 【職責】呼叫鏈每格的中文說明：key 為 {@code 完整類別名#方法}。 */
    public Map<String, String> methods() {
        return methods;
    }

    /**
     * 【職責】入口在 {@code entries} 字典裡的 key：{@code 服務 種類 細節}，如 {@code order-service HTTP POST /api/orders}。
     * <p>【概念】規則必須與前端 {@code codeTrace.js#entryKey} 一致；同一個 property 在不同服務是不同入口，所以帶服務名。
     */
    public static String entryKey(Entry entry) {
        String detail = switch (entry.kind()) {
            case "HTTP" -> entry.method() + " " + entry.path();
            case "KAFKA" -> entry.topic();
            case "SCHEDULED" -> entry.property();
            default -> null;
        };
        return detail == null ? null : entry.service() + " " + entry.kind() + " " + detail;
    }

    /** 【職責】依類別名字尾判斷分層：Controller／Listener／Job／Client／Publisher／Service／Other。 */
    public static String layerOf(String simpleName) {
        if (simpleName.endsWith("Controller")) {
            return "Controller";
        }
        if (simpleName.endsWith("Consumer") || simpleName.endsWith("Listener")) {
            return "Listener";
        }
        if (simpleName.endsWith("Job")) {
            return "Job";
        }
        if (simpleName.endsWith("Client")) {
            return "Client";
        }
        if (simpleName.endsWith("Publisher")) {
            return "Publisher";
        }
        if (simpleName.endsWith("Service")) {
            return "Service";
        }
        return "Other";
    }

    /** 【職責】由套件名推回服務名：{@code com.fintech.demo.risk.*} → {@code risk-service}；無法判斷回空字串。 */
    public static String serviceOfRef(String className) {
        Matcher m = SERVICE_OF_REF.matcher(className);
        return m.find() ? m.group(1) + "-service" : "";
    }

    /** 【職責】服務名 → 套件前綴：{@code order-service} → {@code com.fintech.demo.order.}。 */
    public static String packagePrefixOf(String service) {
        return "com.fintech.demo." + service.replace("-service", "") + ".";
    }

    /** 【職責】入口種類 → 呼叫鏈第一格應有的分層。 */
    public static String expectedFirstLayer(String kind) {
        return switch (kind) {
            case "HTTP" -> "Controller";
            case "KAFKA" -> "Listener";
            case "SCHEDULED" -> "Job";
            default -> "?";
        };
    }

    private static Path resolve() {
        Path relative = Paths.get(RELATIVE_PATH);
        Path dir = Paths.get("").toAbsolutePath().normalize();
        for (int i = 0; i < 8 && dir != null; i++) {
            Path candidate = dir.resolve(relative);
            if (Files.isRegularFile(candidate)) {
                return candidate;
            }
            dir = dir.getParent();
        }
        throw new UncheckedIOException(new IOException(
                RELATIVE_PATH + " not found (searched upward from " + Paths.get("").toAbsolutePath() + ")"));
    }
}
