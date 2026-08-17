package com.storeall.api.controller;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.storeall.api.config.AppProperties;
import com.storeall.api.entity.User;
import com.storeall.api.repository.DeliveryDeviceTokenRepository;
import com.storeall.api.service.FcmService;
import com.storeall.api.service.TelegramService;
import com.storeall.api.service.WebPushService;

@RestController
@RequestMapping("/api/manager/{storeId}/notifications")
@PreAuthorize("hasAnyRole('SUPER_ADMIN', 'MANAGER')")
public class AdminNotificationHealthController {

    private final TelegramService telegramService;
    private final AppProperties appProperties;
    private final DeliveryDeviceTokenRepository deviceTokenRepo;
    private final WebPushService webPushService;
    private final FcmService fcmService;

    public AdminNotificationHealthController(
        TelegramService telegramService,
        AppProperties appProperties,
        DeliveryDeviceTokenRepository deviceTokenRepo,
        WebPushService webPushService,
        FcmService fcmService
    ) {
        this.telegramService = telegramService;
        this.appProperties = appProperties;
        this.deviceTokenRepo = deviceTokenRepo;
        this.webPushService = webPushService;
        this.fcmService = fcmService;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        boolean telegramConfigured = telegramService.isConfigured();
        boolean telegramWorking = telegramService.healthCheckTokenOnly();

        boolean fcmEnabled = appProperties.getDelivery().getFcm().isEnabled();
        // "initialized" est interne au FcmService; ici on expose l'état "configurable" (enabled + path set).
        String fcmPath = appProperties.getDelivery().getFcm().getServiceAccountPath();
        boolean fcmConfigPresent = fcmPath != null && !fcmPath.isBlank();

        int staffFcmTokens = deviceTokenRepo.findByUserRoleAndIsActiveTrue(User.Role.SUPER_ADMIN).size()
            + deviceTokenRepo.findByUserRoleAndIsActiveTrue(User.Role.MANAGER).size();
        int deliveryFcmTokens = deviceTokenRepo.findByUserRoleAndIsActiveTrue(User.Role.DELIVERY_AGENT).size();
        return ResponseEntity.ok(Map.of(
            "telegram", Map.of(
                "configured", telegramConfigured,
                "working", telegramWorking
            ),
            "webpush", Map.of(
                "ready", webPushService.isReady()
            ),
            "fcm", Map.of(
                "enabled", fcmEnabled,
                "configPresent", fcmConfigPresent,
                "ready", fcmService.isReady()
            ),
            "tokens", Map.of(
                "staffFcm", staffFcmTokens,
                "deliveryAgentsFcm", deliveryFcmTokens
            ),
            "hint", "Navigateur : permission + SW (/sw.js) + POST /api/notifications/push/subscribe. APK : notifications locales (SSE) + FCM si compte de service Admin configuré."
        ));
    }
}

