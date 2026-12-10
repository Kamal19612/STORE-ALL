package com.storeall.api.service;

import java.util.Collection;
import java.util.HashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArraySet;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import jakarta.annotation.PreDestroy;

/**
 * Service gérant les connexions SSE (Server-Sent Events) pour les
 * notifications temps réel vers l'admin et les livreurs.
 */
@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    private final Map<String, Set<SseEmitter>> emitters = new ConcurrentHashMap<>();
    private final Map<String, Set<String>> userRoles = new ConcurrentHashMap<>();
    /** username → storeId (null = SUPER_ADMIN / pas de boutique). */
    private final Map<String, Long> userStoreIds = new ConcurrentHashMap<>();

    public SseEmitter subscribe(String username, Collection<String> roles) {
        return subscribe(username, roles, null);
    }

    public SseEmitter subscribe(String username, Collection<String> roles, Long storeId) {
        SseEmitter emitter = new SseEmitter(Long.MAX_VALUE);
        userRoles.put(username, new HashSet<>(roles));
        if (storeId != null) {
            userStoreIds.put(username, storeId);
        } else {
            userStoreIds.remove(username);
        }
        emitters.computeIfAbsent(username, k -> new CopyOnWriteArraySet<>()).add(emitter);

        Runnable cleanup = () -> {
            Set<SseEmitter> set = emitters.get(username);
            if (set != null) {
                set.remove(emitter);
                if (set.isEmpty()) {
                    emitters.remove(username);
                    userRoles.remove(username);
                    userStoreIds.remove(username);
                }
            }
            log.debug("SSE déconnecté : {}", username);
        };

        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(e -> {
            log.debug("SSE erreur pour {} : {}", username, e.getMessage());
            cleanup.run();
        });

        try {
            emitter.send(SseEmitter.event()
                    .name("connected")
                    .data(Map.of("message", "Flux de notifications actif"), MediaType.APPLICATION_JSON));
        } catch (Exception e) {
            log.warn("Impossible d'envoyer l'événement de connexion à {} : {}", username, e.getMessage());
        }

        log.info("SSE connecté : {} (rôles: {}, storeId={})", username, roles, storeId);
        return emitter;
    }

    public void notifyByRole(String role, String eventType, Object data) {
        notifyByRole(role, eventType, data, null);
    }

    /**
     * @param storeId si non null, les managers/livreurs ne reçoivent que les events de leur boutique ;
     *                SUPER_ADMIN reçoit toujours.
     */
    public void notifyByRole(String role, String eventType, Object data, Long storeId) {
        boolean superAdminRole = "ROLE_SUPER_ADMIN".equals(role);
        userRoles.forEach((username, roles) -> {
            if (!roles.contains(role)) {
                return;
            }
            if (!superAdminRole && storeId != null) {
                Long userStore = userStoreIds.get(username);
                if (userStore != null && !Objects.equals(userStore, storeId)) {
                    return;
                }
            }
            Set<SseEmitter> set = emitters.get(username);
            if (set == null || set.isEmpty()) {
                return;
            }
            for (SseEmitter emitter : set) {
                try {
                    emitter.send(SseEmitter.event()
                            .name(eventType)
                            .data(data, MediaType.APPLICATION_JSON));
                } catch (Exception e) {
                    log.debug("Impossible d'envoyer la notification à {} : {}", username, e.getMessage());
                    set.remove(emitter);
                }
            }
            if (set.isEmpty()) {
                emitters.remove(username);
                userRoles.remove(username);
                userStoreIds.remove(username);
            }
        });
    }

    public void notifyAdmins(String eventType, Object data) {
        notifyAdmins(eventType, data, null);
    }

    public void notifyAdmins(String eventType, Object data, Long storeId) {
        notifyByRole("ROLE_SUPER_ADMIN", eventType, data, null);
        notifyByRole("ROLE_MANAGER", eventType, data, storeId);
    }

    public void notifyDeliveryAgents(String eventType, Object data) {
        notifyDeliveryAgents(eventType, data, null);
    }

    public void notifyDeliveryAgents(String eventType, Object data, Long storeId) {
        notifyByRole("ROLE_MANAGER", eventType, data, storeId);
        notifyByRole("ROLE_SUPER_ADMIN", eventType, data, null);
        notifyByRole("ROLE_DELIVERY_AGENT", eventType, data, storeId);
    }

    @Scheduled(fixedRate = 20000)
    public void sendHeartbeat() {
        if (emitters.isEmpty()) {
            return;
        }
        emitters.forEach((username, set) -> {
            if (set == null || set.isEmpty()) {
                return;
            }
            for (SseEmitter emitter : set) {
                try {
                    emitter.send(SseEmitter.event()
                            .name("heartbeat")
                            .data(Map.of("t", System.currentTimeMillis()), MediaType.APPLICATION_JSON));
                } catch (Exception e) {
                    set.remove(emitter);
                }
            }
            if (set.isEmpty()) {
                emitters.remove(username);
                userRoles.remove(username);
                userStoreIds.remove(username);
            }
        });
    }

    public int getActiveConnections() {
        return emitters.values().stream().mapToInt(s -> s == null ? 0 : s.size()).sum();
    }

    @PreDestroy
    public void closeAll() {
        log.info("Fermeture de {} connexions SSE...", emitters.size());
        emitters.values().forEach(set -> {
            if (set == null) {
                return;
            }
            set.forEach(emitter -> {
                try {
                    emitter.complete();
                } catch (Exception ignored) {
                }
            });
        });
        emitters.clear();
        userRoles.clear();
        userStoreIds.clear();
    }
}
