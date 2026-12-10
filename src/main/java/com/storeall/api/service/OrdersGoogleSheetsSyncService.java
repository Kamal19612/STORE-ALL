package com.storeall.api.service;

import java.security.GeneralSecurityException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.storeall.api.dto.OrdersSheetSyncSummary;
import com.storeall.api.entity.AppSetting;
import com.storeall.api.entity.Order;
import com.storeall.api.entity.OrderItem;
import com.storeall.api.entity.Store;
import com.storeall.api.repository.AppSettingRepository;
import com.storeall.api.repository.OrderRepository;
import com.storeall.api.repository.StoreRepository;
import com.storeall.api.tenant.StoreContext;

import lombok.extern.slf4j.Slf4j;

@Service
@Slf4j
public class OrdersGoogleSheetsSyncService {

    private static final DateTimeFormatter DT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    @Autowired
    private GoogleSheetsService googleSheetsService;

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private AppSettingRepository appSettingRepository;

    @Autowired
    private StoreRepository storeRepository;

    @Autowired
    private AppSettingService appSettingService;

    /**
     * Sync planifiée : une passe par boutique avec StoreContext, feuille résolue par store.
     */
    @org.springframework.scheduling.annotation.Scheduled(
        fixedRateString = "${orders.sheets.sync-rate:60000}",
        initialDelayString = "${orders.sheets.sync-initial-delay:45000}")
    public void syncOrdersScheduled() {
        List<Store> stores = storeRepository.findAll();
        for (Store store : stores) {
            if (store == null || store.getId() == null) {
                continue;
            }
            Store previous = StoreContext.get();
            try {
                StoreContext.set(store);
                boolean isEnabled = appSettingService.getSettingValueForStore(store.getId(), "google_orders_sheet_sync_enabled")
                        .map(v -> !"false".equalsIgnoreCase(v))
                        .orElseGet(() -> appSettingRepository.findByKey("google_orders_sheet_sync_enabled")
                                .map(s -> !"false".equalsIgnoreCase(s.getValue()))
                                .orElse(true));
                if (!isEnabled) {
                    continue;
                }
                OrdersSheetSyncSummary r = syncAllOrders(null);
                if (r.getError() != null && !r.getError().isBlank()) {
                    log.warn("⚠️ Sync commandes Sheets store={} : {}", store.getCode(), r.getError());
                } else if (r.getOrdersExported() > 0 || (r.getSpreadsheetId() != null && !r.getSpreadsheetId().isBlank())) {
                    log.info("✅ Sync commandes Sheets store={} orders={} rows={}",
                            store.getCode(), r.getOrdersExported(), r.getRowsWritten());
                }
            } catch (Exception e) {
                log.warn("⚠️ Sync commandes Sheets store={} : {}", store.getCode(), e.toString());
            } finally {
                if (previous != null) {
                    StoreContext.set(previous);
                } else {
                    StoreContext.clear();
                }
            }
        }
    }

    public OrdersSheetSyncSummary syncAllOrders(String spreadsheetIdOverride) {
        OrdersSheetSyncSummary summary = new OrdersSheetSyncSummary();
        Long storeId = StoreContext.getStoreIdOrNull();

        String spreadsheetId = resolveSpreadsheetId(spreadsheetIdOverride, storeId);
        String tab = resolveSheetTab(storeId);

        summary.setSpreadsheetId(spreadsheetId);
        summary.setSheetTab(tab);

        if (spreadsheetId == null || spreadsheetId.isBlank()) {
            summary.setError("Spreadsheet ID manquant (google_orders_sheet_id / google_sheet_id) pour la boutique.");
            return summary;
        }

        List<Order> orders = storeId != null
                ? orderRepository.findAllNotDeletedForExportByStore(storeId)
                : orderRepository.findAllNotDeletedForExport();

        List<List<Object>> values = new ArrayList<>();
        values.add(List.of(
            "id",
            "orderNumber",
            "status",
            "createdAt",
            "updatedAt",
            "customerName",
            "customerPhone",
            "customerAddress",
            "fulfillmentType",
            "deliveryType",
            "scheduledTime",
            "deliveryCost",
            "distanceKm",
            "subtotal",
            "tax",
            "total",
            "items",
            "storeId",
            "storeCode"
        ));

        for (Order o : orders) {
            values.add(List.of(
                o.getId() != null ? o.getId().toString() : "",
                safe(o.getOrderNumber()),
                o.getStatus() != null ? o.getStatus().name() : "",
                o.getCreatedAt() != null ? o.getCreatedAt().format(DT) : "",
                o.getUpdatedAt() != null ? o.getUpdatedAt().format(DT) : "",
                safe(o.getCustomerName()),
                safe(o.getCustomerPhone()),
                safe(o.getCustomerAddress()),
                o.getFulfillmentType() != null ? o.getFulfillmentType().name() : "DELIVERY",
                safe(o.getDeliveryType()),
                safe(o.getScheduledTime()),
                o.getDeliveryCost() != null ? o.getDeliveryCost().toString() : "",
                o.getDistance() != null ? o.getDistance().toString() : "",
                o.getSubtotal() != null ? o.getSubtotal().toString() : "",
                o.getTax() != null ? o.getTax().toString() : "",
                o.getTotal() != null ? o.getTotal().toString() : "",
                formatItems(o.getItems()),
                o.getStore() != null && o.getStore().getId() != null ? o.getStore().getId().toString() : "",
                o.getStore() != null ? safe(o.getStore().getCode()) : ""
            ));
        }

        String clearRange = tab + "!A:Z";
        String writeRange = tab + "!A1";

        try {
            log.info("🧾 Export commandes -> Sheets. storeId={} spreadsheetId={} tab={} orders={}",
                    storeId, spreadsheetId, tab, orders.size());
            googleSheetsService.clearValues(spreadsheetId, clearRange);
            googleSheetsService.updateValues(spreadsheetId, writeRange, values);

            summary.setOrdersExported(orders.size());
            summary.setRowsWritten(values.size());

            String lastSync = LocalDateTime.now().toString();
            summary.setLastSyncIso(lastSync);
            saveSetting(storeId, "google_orders_sheet_last_sync", lastSync,
                    "Dernière synchro commandes -> Google Sheets (ISO)");
        } catch (java.io.IOException | GeneralSecurityException e) {
            log.error("Erreur export commandes Google Sheets", e);
            summary.setError("Erreur Google Sheets: " + e.getMessage());
        }

        return summary;
    }

    private String resolveSpreadsheetId(String override, Long storeId) {
        if (override != null && !override.isBlank()) {
            return override.trim();
        }
        if (storeId != null) {
            String fromStore = appSettingService.getSettingValueForStore(storeId, "google_orders_sheet_id")
                    .filter(v -> v != null && !v.isBlank())
                    .or(() -> appSettingService.getSettingValueForStore(storeId, "google_sheet_id")
                            .filter(v -> v != null && !v.isBlank()))
                    .orElse(null);
            if (fromStore != null) {
                return fromStore;
            }
        }
        return appSettingRepository.findByKey("google_orders_sheet_id")
            .map(AppSetting::getValue)
            .filter(v -> v != null && !v.isBlank())
            .orElseGet(() -> appSettingRepository.findByKey("google_sheet_id")
                .map(AppSetting::getValue)
                .filter(v -> v != null && !v.isBlank())
                .orElse(null));
    }

    private String resolveSheetTab(Long storeId) {
        if (storeId != null) {
            return appSettingService.getSettingValueForStore(storeId, "google_orders_sheet_tab")
                    .filter(v -> v != null && !v.isBlank())
                    .orElse("Commandes");
        }
        return appSettingRepository.findByKey("google_orders_sheet_tab")
            .map(AppSetting::getValue)
            .filter(v -> v != null && !v.isBlank())
            .orElse("Commandes");
    }

    private void saveSetting(Long storeId, String key, String value, String description) {
        AppSetting s;
        if (storeId != null) {
            s = appSettingRepository.findFirstByKeyAndStoreIdOrderByIdAsc(key, storeId)
                    .orElseGet(() -> AppSetting.builder()
                            .key(key)
                            .description(description)
                            .store(Store.builder().id(storeId).build())
                            .build());
        } else {
            s = appSettingRepository.findByKey(key)
                    .orElse(AppSetting.builder().key(key).description(description).build());
        }
        s.setValue(value);
        appSettingRepository.save(s);
    }

    private String safe(String v) {
        return v == null ? "" : v.trim();
    }

    private String formatItems(List<OrderItem> items) {
        if (items == null || items.isEmpty()) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        for (OrderItem it : items) {
            try {
                String name = it.getProduct() != null ? it.getProduct().getName() : "Produit";
                sb.append(it.getQuantity()).append("x ").append(name);
                if (it.getTotalPrice() != null) {
                    sb.append(" (").append(it.getTotalPrice()).append(")");
                }
                sb.append("; ");
            } catch (Exception ignored) {
            }
        }
        return sb.toString().trim();
    }
}
