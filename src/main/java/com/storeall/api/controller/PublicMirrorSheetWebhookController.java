package com.storeall.api.controller;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.storeall.api.service.ProductMirrorSheetsService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Webhook public pour Apps Script (onEdit) → miroir catalogue.
 */
@RestController
@RequestMapping("/api/public/mirror-sheet")
@RequiredArgsConstructor
@Slf4j
public class PublicMirrorSheetWebhookController {

    private final ProductMirrorSheetsService mirrorSheetsService;

    @PostMapping("/webhook")
    public ResponseEntity<?> webhook(
            @RequestParam("storeId") Long storeId,
            @RequestParam("secret") String secret,
            @RequestBody Map<String, Object> payload) {
        try {
            Map<String, Object> result = mirrorSheetsService.applyWebhook(storeId, secret, payload);
            return ResponseEntity.ok(result);
        } catch (SecurityException e) {
            log.warn("[mirror-sheet] webhook secret invalide storeId={}", storeId);
            return ResponseEntity.status(401).body(Map.of("error", "unauthorized"));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        } catch (Exception e) {
            log.error("[mirror-sheet] webhook storeId={}: {}", storeId, e.toString());
            return ResponseEntity.internalServerError()
                    .body(Map.of("error", e.getMessage() == null ? e.toString() : e.getMessage()));
        }
    }
}
