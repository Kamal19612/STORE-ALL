package com.storeall.api.controller;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.storeall.api.service.GoogleSheetsService;
import com.storeall.api.service.ProductMirrorSheetsService;
import com.storeall.api.tenant.StoreContext;

import lombok.RequiredArgsConstructor;

/**
 * Miroir catalogue Google Sheets (temps réel) — distinct de l'import legacy.
 * Configuration réservée au super admin ; les managers ont un statut lecture seule.
 */
@RestController
@RequestMapping({
    "/api/admin/products/mirror-sheet",
    "/api/manager/{storeId}/products/mirror-sheet"
})
@RequiredArgsConstructor
public class ProductMirrorSheetController {

    private final ProductMirrorSheetsService mirrorSheetsService;
    private final GoogleSheetsService googleSheetsService;

    @GetMapping("/status")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','MANAGER')")
    public ResponseEntity<Map<String, String>> status(Authentication authentication) {
        Long storeId = requireStoreId();
        Map<String, String> status = mirrorSheetsService.getMirrorStatus(storeId);
        if (isManagerOnly(authentication)) {
            return ResponseEntity.ok(sanitizeForManager(status));
        }
        String email = googleSheetsService.getServiceAccountEmail().orElse("");
        status.put("serviceAccountEmail", email);
        status.put("credentialsConfigured", email.isBlank() ? "false" : "true");
        return ResponseEntity.ok(status);
    }

    @PostMapping("/create")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<?> create() {
        try {
            Map<String, String> status = mirrorSheetsService.createMirrorSpreadsheet(requireStoreId());
            attachServiceAccountEmail(status);
            return ResponseEntity.ok(status);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage() == null ? e.toString() : e.getMessage()));
        }
    }

    @PostMapping("/bind")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<?> bind(@RequestBody Map<String, String> body) {
        try {
            String idOrUrl = body != null ? body.getOrDefault("spreadsheetId", body.get("url")) : null;
            Map<String, String> status = mirrorSheetsService.bindExistingSpreadsheet(requireStoreId(), idOrUrl);
            attachServiceAccountEmail(status);
            return ResponseEntity.ok(status);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage() == null ? e.toString() : e.getMessage()));
        }
    }

    @PutMapping("/enabled")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<Map<String, String>> setEnabled(@RequestBody Map<String, Object> body) {
        Long storeId = requireStoreId();
        boolean enabled = body != null && Boolean.parseBoolean(String.valueOf(body.getOrDefault("enabled", true)));
        mirrorSheetsService.setMirrorEnabled(storeId, enabled);
        Map<String, String> status = mirrorSheetsService.getMirrorStatus(storeId);
        attachServiceAccountEmail(status);
        return ResponseEntity.ok(status);
    }

    @PostMapping("/push-all")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<?> pushAll() {
        try {
            int n = mirrorSheetsService.pushAllProducts(requireStoreId());
            Map<String, String> status = mirrorSheetsService.getMirrorStatus(requireStoreId());
            attachServiceAccountEmail(status);
            return ResponseEntity.ok(Map.of("rows", n, "status", status));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage() == null ? e.toString() : e.getMessage()));
        }
    }

    @GetMapping("/apps-script")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<Map<String, String>> appsScript() {
        Long storeId = requireStoreId();
        return ResponseEntity.ok(Map.of(
                "script", mirrorSheetsService.buildAppsScriptTemplate(storeId),
                "tab", mirrorSheetsService.resolveTab(storeId)));
    }

    private void attachServiceAccountEmail(Map<String, String> status) {
        String email = googleSheetsService.getServiceAccountEmail().orElse("");
        status.put("serviceAccountEmail", email);
        status.put("credentialsConfigured", email.isBlank() ? "false" : "true");
    }

    private static Map<String, String> sanitizeForManager(Map<String, String> full) {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("sheetUrl", full.getOrDefault("sheetUrl", ""));
        m.put("mirror_sheet_last_sync", full.getOrDefault("mirror_sheet_last_sync", ""));
        m.put("enabled", full.getOrDefault("enabled", "false"));
        m.put("configured", String.valueOf(
                full.get("sheetUrl") != null && !full.get("sheetUrl").isBlank()));
        return m;
    }

    private static boolean isManagerOnly(Authentication authentication) {
        if (authentication == null || authentication.getAuthorities() == null) {
            return false;
        }
        boolean manager = false;
        boolean superAdmin = false;
        for (GrantedAuthority a : authentication.getAuthorities()) {
            if ("ROLE_MANAGER".equals(a.getAuthority())) {
                manager = true;
            }
            if ("ROLE_SUPER_ADMIN".equals(a.getAuthority())) {
                superAdmin = true;
            }
        }
        return manager && !superAdmin;
    }

    private static Long requireStoreId() {
        Long storeId = StoreContext.getStoreIdOrNull();
        if (storeId == null) {
            throw new IllegalStateException("Boutique requise (contexte manager)");
        }
        return storeId;
    }
}
