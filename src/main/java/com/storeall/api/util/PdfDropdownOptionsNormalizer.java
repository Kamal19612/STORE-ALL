package com.storeall.api.util;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * JSON des options de listes déroulantes AcroForm autorisées par produit.
 * Carte vide / null = toutes les options du PDF (« tout afficher »).
 */
public final class PdfDropdownOptionsNormalizer {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private PdfDropdownOptionsNormalizer() {}

    public static Map<String, List<String>> parse(String json) {
        if (json == null || json.isBlank()) {
            return Map.of();
        }
        try {
            Map<String, Object> raw = MAPPER.readValue(json, new TypeReference<>() {});
            return compact(raw);
        } catch (Exception ex) {
            return Map.of();
        }
    }

    /**
     * Compacte une carte API : clés vides et listes vides omises (tout afficher).
     */
    public static Map<String, List<String>> compact(Map<String, ?> raw) {
        if (raw == null || raw.isEmpty()) {
            return Map.of();
        }
        Map<String, List<String>> out = new LinkedHashMap<>();
        for (Map.Entry<String, ?> entry : raw.entrySet()) {
            String key = entry.getKey() == null ? "" : entry.getKey().trim();
            if (key.isEmpty()) {
                continue;
            }
            List<String> values = normalizeValueList(entry.getValue());
            if (values.isEmpty()) {
                continue;
            }
            out.put(key, values);
        }
        return out.isEmpty() ? Map.of() : Map.copyOf(out);
    }

    public static String toJson(Map<String, ?> raw) {
        Map<String, List<String>> compact = compact(raw);
        if (compact.isEmpty()) {
            return null;
        }
        try {
            return MAPPER.writeValueAsString(compact);
        } catch (Exception ex) {
            return null;
        }
    }

    /**
     * Vérifie que chaque champ restreint a une valeur présente dans la whitelist.
     * Liste absente ou vide = pas de restriction.
     */
    public static void assertSubmittedValuesAllowed(String allowedJson, String submittedJson) {
        Map<String, List<String>> allowed = parse(allowedJson);
        if (allowed.isEmpty()) {
            return;
        }
        Map<String, String> submitted = parseSubmittedValues(submittedJson);
        for (Map.Entry<String, List<String>> entry : allowed.entrySet()) {
            List<String> opts = entry.getValue();
            if (opts == null || opts.isEmpty()) {
                continue;
            }
            String value = submitted.getOrDefault(entry.getKey(), "");
            if (!opts.contains(value)) {
                throw new RuntimeException(
                        "Option non autorisée pour le champ « "
                                + entry.getKey()
                                + " »"
                                + (value.isBlank() ? "" : " : " + value));
            }
        }
    }

    static Map<String, String> parseSubmittedValues(String json) {
        if (json == null || json.isBlank()) {
            return Map.of();
        }
        try {
            Map<String, Object> raw = MAPPER.readValue(json, new TypeReference<>() {});
            if (raw == null || raw.isEmpty()) {
                return Map.of();
            }
            Map<String, String> out = new LinkedHashMap<>();
            for (Map.Entry<String, Object> entry : raw.entrySet()) {
                if (entry.getKey() == null || entry.getKey().isBlank()) {
                    continue;
                }
                Object v = entry.getValue();
                out.put(entry.getKey(), v == null ? "" : String.valueOf(v).trim());
            }
            return out;
        } catch (Exception ex) {
            return Map.of();
        }
    }

    private static List<String> normalizeValueList(Object value) {
        LinkedHashSet<String> unique = new LinkedHashSet<>();
        if (value instanceof List<?> list) {
            for (Object item : list) {
                addNonBlank(unique, item);
            }
        } else if (value instanceof String[] arr) {
            for (String item : arr) {
                addNonBlank(unique, item);
            }
        } else if (value instanceof String s) {
            addNonBlank(unique, s);
        }
        return unique.isEmpty() ? List.of() : List.copyOf(new ArrayList<>(unique));
    }

    private static void addNonBlank(LinkedHashSet<String> unique, Object item) {
        if (item == null) {
            return;
        }
        String s = String.valueOf(item).trim();
        if (!s.isEmpty()) {
            unique.add(s);
        }
    }
}
