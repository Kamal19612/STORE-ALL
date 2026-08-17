package com.storeall.api.tenant;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import com.storeall.api.service.ProductMirrorSheetsService;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Component
@RequiredArgsConstructor
@Slf4j
public class ProductExternalIdBackfill {

    private final ProductMirrorSheetsService productMirrorSheetsService;

    @EventListener(ApplicationReadyEvent.class)
    public void backfill() {
        try {
            int n = productMirrorSheetsService.backfillMissingExternalIds();
            if (n > 0) {
                log.info("[TENANT] externalId backfill: {} produit(s)", n);
            }
        } catch (Exception e) {
            log.warn("[TENANT] externalId backfill échoué: {}", e.toString());
        }
    }
}
