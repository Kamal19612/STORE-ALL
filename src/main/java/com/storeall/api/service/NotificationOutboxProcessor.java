package com.storeall.api.service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.storeall.api.config.AppProperties;
import com.storeall.api.entity.NotificationOutbox;
import com.storeall.api.entity.Order;
import com.storeall.api.repository.NotificationOutboxRepository;
import com.storeall.api.repository.OrderRepository;
import com.storeall.api.util.PdfFieldValuesFormatter;

/**
 * Rejoue les notifications outbox en statut PENDING / RETRY.
 */
@Service
public class NotificationOutboxProcessor {

    private static final Logger log = LoggerFactory.getLogger(NotificationOutboxProcessor.class);

    private final NotificationOutboxRepository outboxRepository;
    private final NotificationOutboxService outboxService;
    private final OrderRepository orderRepository;
    private final ObjectMapper objectMapper;
    private final AppProperties appProperties;
    private final AppSettingService appSettingService;

    @Autowired
    @Lazy
    private TelegramService telegramService;

    @Autowired
    @Lazy
    private WebPushService webPushService;

    @Autowired(required = false)
    @Lazy
    private FcmService fcmService;

    public NotificationOutboxProcessor(
            NotificationOutboxRepository outboxRepository,
            NotificationOutboxService outboxService,
            OrderRepository orderRepository,
            ObjectMapper objectMapper,
            AppProperties appProperties,
            AppSettingService appSettingService) {
        this.outboxRepository = outboxRepository;
        this.outboxService = outboxService;
        this.orderRepository = orderRepository;
        this.objectMapper = objectMapper;
        this.appProperties = appProperties;
        this.appSettingService = appSettingService;
    }

    @Scheduled(fixedDelayString = "${notifications.outbox.poll-ms:15000}", initialDelayString = "20000")
    @Transactional
    public void processDue() {
        List<NotificationOutbox> due = outboxRepository.findDue(LocalDateTime.now(), PageRequest.of(0, 25));
        if (due.isEmpty()) {
            return;
        }
        for (NotificationOutbox row : due) {
            try {
                outboxService.markInProgress(row);
                replay(row);
                outboxService.markSent(row.getId());
            } catch (Exception e) {
                log.warn("[OUTBOX] retry fail id={} channel={} order={} err={}",
                        row.getId(), row.getChannel(), row.getOrderNumber(), e.toString());
                outboxService.markFailedAndScheduleRetry(row.getId(), e.toString(), row.getAttempts() + 1);
            }
        }
    }

    private void replay(NotificationOutbox row) throws Exception {
        Order order = null;
        if (row.getOrderId() != null) {
            order = orderRepository.findById(row.getOrderId()).orElse(null);
        }
        if (order == null && row.getOrderNumber() != null && !row.getOrderNumber().isBlank()) {
            order = orderRepository.findWithDetailsByOrderNumber(row.getOrderNumber()).orElse(null);
        }
        if (order == null) {
            throw new IllegalStateException("Commande introuvable pour outbox id=" + row.getId());
        }

        Long storeId = row.getStoreId() != null
                ? row.getStoreId()
                : (order.getStore() != null ? order.getStore().getId() : null);
        String storeName = appSettingService.resolveStoreDisplayName(storeId);

        switch (row.getEventType()) {
            case NEW_ORDER_ADMIN -> replayNewOrder(row, order, storeId, storeName);
            case ORDER_STATUS_ADMIN -> replayOrderStatus(row, order);
            case NEW_DELIVERY -> replayNewDelivery(row, order, storeId, storeName);
            case CUSTOMER_STATUS -> {
                // best-effort : déjà géré en direct ; skip
            }
            default -> throw new IllegalStateException("EventType non géré: " + row.getEventType());
        }
    }

    private void replayNewOrder(NotificationOutbox row, Order order, Long storeId, String storeName) throws Exception {
        String currency = appProperties.getCurrency() != null ? appProperties.getCurrency() : "FCFA";
        String customization = PdfFieldValuesFormatter.compactSummary(order.getItems());
        boolean pickup = order.isPickup();
        String title = (pickup ? "🏪 Retrait en boutique" : "🛒 Nouvelle commande") + " — " + storeName;
        String body = "#" + order.getOrderNumber() + " — " + order.getCustomerName()
                + (pickup ? " · Retrait" : " · Livraison");
        if (!customization.isBlank()) {
            body += "\n" + customization;
        }

        switch (row.getChannel()) {
            case TELEGRAM -> telegramService.sendNewOrderNotification(order, currency);
            case WEBPUSH -> webPushService.notifyAdmins(title, body, "order-" + order.getOrderNumber(), storeId);
            case FCM -> {
                if (fcmService == null) {
                    throw new IllegalStateException("FCM non disponible");
                }
                fcmService.notifyAdminsNewOrder(order);
            }
            default -> throw new IllegalStateException("Canal non géré: " + row.getChannel());
        }
    }

    @SuppressWarnings("unchecked")
    private void replayOrderStatus(NotificationOutbox row, Order order) throws Exception {
        String actor = "";
        if (row.getPayloadJson() != null && !row.getPayloadJson().isBlank()) {
            Map<String, Object> payload = objectMapper.readValue(row.getPayloadJson(), Map.class);
            Object a = payload.get("actorUsername");
            if (a != null) {
                actor = String.valueOf(a);
            }
        }
        switch (row.getChannel()) {
            case FCM -> {
                if (fcmService == null) {
                    throw new IllegalStateException("FCM non disponible");
                }
                fcmService.notifyAdminsOrderStatus(order, actor);
            }
            case WEBPUSH -> webPushService.notifyAdmins(
                    "Statut commande",
                    "#" + order.getOrderNumber() + " → " + order.getStatus(),
                    "status-" + order.getOrderNumber(),
                    row.getStoreId());
            case TELEGRAM -> {
                // pas de canal Telegram dédié statut dans outbox actuel
            }
            default -> throw new IllegalStateException("Canal non géré: " + row.getChannel());
        }
    }

    private void replayNewDelivery(NotificationOutbox row, Order order, Long storeId, String storeName) throws Exception {
        String title = "🚚 Nouvelle livraison — " + storeName;
        String body = "Commande #" + order.getOrderNumber();
        switch (row.getChannel()) {
            case WEBPUSH -> webPushService.notifyDeliveryAgents(
                    title, body, "delivery-" + order.getOrderNumber(), storeId);
            case FCM -> {
                if (fcmService == null) {
                    throw new IllegalStateException("FCM non disponible");
                }
                fcmService.notifyDeliveryAgentsNewDelivery(order);
            }
            case TELEGRAM -> {
                // no-op
            }
            default -> throw new IllegalStateException("Canal non géré: " + row.getChannel());
        }
    }
}
