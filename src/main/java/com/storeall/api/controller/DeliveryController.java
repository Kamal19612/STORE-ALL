package com.storeall.api.controller;

import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.storeall.api.dto.DeliveryOrderResponse;
import com.storeall.api.entity.Order;

/**
 * API livraison (prise en charge, code client) : staff boutique (MANAGER / SUPER_ADMIN / DELIVERY_AGENT).
 * Les réponses n'exposent jamais {@code confirmationCode}.
 */
@CrossOrigin(origins = "*", maxAge = 3600)
@RestController
@RequestMapping("/api/delivery/orders")
@PreAuthorize("hasAnyRole('SUPER_ADMIN', 'MANAGER', 'DELIVERY_AGENT')")
public class DeliveryController {

    @Autowired
    private com.storeall.api.service.OrderService orderService;

    @GetMapping
    public ResponseEntity<Page<DeliveryOrderResponse>> getOrdersForDelivery(Pageable pageable) {
        return ResponseEntity.ok(orderService.getAvailableDeliveryOrders(pageable).map(DeliveryOrderResponse::from));
    }

    @GetMapping("/my-orders")
    public ResponseEntity<Page<DeliveryOrderResponse>> getMyOrders(
            Pageable pageable,
            org.springframework.security.core.Authentication authentication) {
        String username = authentication.getName();
        return ResponseEntity.ok(orderService.getMyDeliveryOrders(username, pageable).map(DeliveryOrderResponse::from));
    }

    @GetMapping("/history")
    public ResponseEntity<Page<DeliveryOrderResponse>> getMyDeliveryHistory(
            @org.springframework.data.web.PageableDefault(
                    sort = "deliveredAt",
                    direction = org.springframework.data.domain.Sort.Direction.DESC
            ) Pageable pageable,
            @org.springframework.web.bind.annotation.RequestParam(required = false) String deliveredAfter,
            org.springframework.security.core.Authentication authentication) {
        String username = authentication.getName();
        java.time.LocalDateTime since = parseDeliveredAfter(deliveredAfter);
        return ResponseEntity.ok(
                orderService.getMyDeliveryHistory(username, since, pageable).map(DeliveryOrderResponse::from));
    }

    private static java.time.LocalDateTime parseDeliveredAfter(String deliveredAfter) {
        if (deliveredAfter == null || deliveredAfter.isBlank()) {
            return null;
        }
        try {
            return java.time.LocalDateTime.parse(deliveredAfter.trim());
        } catch (Exception e) {
            try {
                return java.time.Instant.parse(deliveredAfter.trim())
                        .atZone(java.time.ZoneId.systemDefault())
                        .toLocalDateTime();
            } catch (Exception ignored) {
                return null;
            }
        }
    }

    @PutMapping("/{id}/claim")
    public ResponseEntity<DeliveryOrderResponse> claimOrder(
            @PathVariable Long id,
            org.springframework.security.core.Authentication authentication) {
        String username = authentication.getName();
        return ResponseEntity.ok(DeliveryOrderResponse.from(orderService.claimOrder(id, username)));
    }

    @org.springframework.web.bind.annotation.PostMapping("/{id}/complete")
    public ResponseEntity<DeliveryOrderResponse> completeDelivery(
            @PathVariable Long id,
            @RequestBody Map<String, String> payload,
            org.springframework.security.core.Authentication authentication) {
        String username = authentication.getName();
        String code = payload.get("code");
        return ResponseEntity.ok(DeliveryOrderResponse.from(orderService.completeDelivery(id, username, code)));
    }

    @PutMapping("/{id}/livraison")
    public ResponseEntity<DeliveryOrderResponse> updateDeliveryStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> payload,
            org.springframework.security.core.Authentication authentication) {
        String username = authentication.getName();
        String status = payload.getOrDefault("status", "").trim().toUpperCase();
        Order result = switch (status) {
            case "CLAIMED" -> orderService.claimOrder(id, username);
            case "DELIVERED" -> {
                String code = payload.get("code");
                yield orderService.completeDelivery(id, username, code != null ? code : "");
            }
            case "FAILED" -> {
                String reason = payload.getOrDefault("reason", "").trim();
                yield orderService.failDelivery(id, username, reason);
            }
            default -> null;
        };
        if (result == null) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.ok(DeliveryOrderResponse.from(result));
    }

    @GetMapping("/sync")
    public ResponseEntity<List<DeliveryOrderResponse>> syncOrders(
            @org.springframework.web.bind.annotation.RequestParam(required = false) String lastSync) {
        return ResponseEntity.ok(
                orderService.syncOrders(lastSync).stream().map(DeliveryOrderResponse::from).toList());
    }
}
