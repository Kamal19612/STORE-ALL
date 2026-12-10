package com.storeall.api.service;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

import org.springframework.stereotype.Service;

import com.storeall.api.tenant.StoreContext;

import lombok.RequiredArgsConstructor;

/**
 * Révision in-memory du catalogue par boutique : la vitrine poll cette valeur
 * et ne refetch les produits que lorsqu'elle change.
 */
@Service
@RequiredArgsConstructor
public class CatalogSyncService {

    private final NotificationService notificationService;
    private final Map<Long, AtomicLong> revisions = new ConcurrentHashMap<>();

    public long bumpCurrentStore() {
        return bump(StoreContext.getStoreIdOrNull());
    }

    public long bump(Long storeId) {
        if (storeId == null) {
            return 0L;
        }
        long next = revisions.computeIfAbsent(storeId, id -> new AtomicLong(0)).incrementAndGet();
        notificationService.notifyAdmins("catalog_changed", Map.of(
                "storeId", storeId,
                "revision", next), storeId);
        return next;
    }

    public long current(Long storeId) {
        if (storeId == null) {
            return 0L;
        }
        AtomicLong rev = revisions.get(storeId);
        return rev == null ? 0L : rev.get();
    }

    public long currentForContext() {
        return current(StoreContext.getStoreIdOrNull());
    }
}
