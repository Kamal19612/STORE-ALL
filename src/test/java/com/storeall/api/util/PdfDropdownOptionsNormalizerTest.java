package com.storeall.api.util;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

class PdfDropdownOptionsNormalizerTest {

    @Test
    void parseNullOrBlankIsEmpty() {
        assertTrue(PdfDropdownOptionsNormalizer.parse(null).isEmpty());
        assertTrue(PdfDropdownOptionsNormalizer.parse("").isEmpty());
        assertTrue(PdfDropdownOptionsNormalizer.parse("{}").isEmpty());
    }

    @Test
    void compactDropsEmptyLists() {
        Map<String, Object> raw = new LinkedHashMap<>();
        raw.put("Taille", List.of("38", "40"));
        raw.put("Couleur", List.of());
        raw.put("", List.of("x"));
        Map<String, List<String>> compact = PdfDropdownOptionsNormalizer.compact(raw);
        assertEquals(List.of("38", "40"), compact.get("Taille"));
        assertEquals(1, compact.size());
    }

    @Test
    void toJsonNullWhenNothingRestricted() {
        assertNull(PdfDropdownOptionsNormalizer.toJson(null));
        assertNull(PdfDropdownOptionsNormalizer.toJson(Map.of()));
        assertNull(PdfDropdownOptionsNormalizer.toJson(Map.of("Taille", List.of())));
    }

    @Test
    void roundTripSubset() {
        String json = PdfDropdownOptionsNormalizer.toJson(Map.of("Taille", List.of("38", "40")));
        Map<String, List<String>> parsed = PdfDropdownOptionsNormalizer.parse(json);
        assertEquals(List.of("38", "40"), parsed.get("Taille"));
    }

    @Test
    void assertAllowsWhenNoRestriction() {
        PdfDropdownOptionsNormalizer.assertSubmittedValuesAllowed(null, "{\"Taille\":\"99\"}");
        PdfDropdownOptionsNormalizer.assertSubmittedValuesAllowed("{}", "{\"Taille\":\"99\"}");
    }

    @Test
    void assertAcceptsAllowedValue() {
        String allowed = PdfDropdownOptionsNormalizer.toJson(Map.of("Taille", List.of("38", "40")));
        PdfDropdownOptionsNormalizer.assertSubmittedValuesAllowed(allowed, "{\"Taille\":\"38\"}");
    }

    @Test
    void assertRejectsUnknownValue() {
        String allowed = PdfDropdownOptionsNormalizer.toJson(Map.of("Taille", List.of("38", "40")));
        RuntimeException ex = assertThrows(
                RuntimeException.class,
                () -> PdfDropdownOptionsNormalizer.assertSubmittedValuesAllowed(allowed, "{\"Taille\":\"41\"}"));
        assertTrue(ex.getMessage().contains("Taille"));
    }

    @Test
    void assertRejectsMissingRestrictedValue() {
        String allowed = PdfDropdownOptionsNormalizer.toJson(Map.of("Taille", List.of("38")));
        assertThrows(
                RuntimeException.class,
                () -> PdfDropdownOptionsNormalizer.assertSubmittedValuesAllowed(allowed, "{}"));
    }
}
