package com.storeall.api.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import com.storeall.api.entity.Order;

import lombok.Builder;
import lombok.Data;

/**
 * Vue commande pour l'API livreur — sans {@code confirmationCode}.
 */
@Data
@Builder
public class DeliveryOrderResponse {

    private Long id;
    private String orderNumber;
    private String status;
    private String fulfillmentType;
    private String deliveryType;
    private String scheduledTime;
    private String customerName;
    private String customerPhone;
    private String customerAddress;
    private String customerNotes;
    private BigDecimal customerLatitude;
    private BigDecimal customerLongitude;
    private String manualLocationLink;
    private BigDecimal deliveryCost;
    private BigDecimal distance;
    private BigDecimal subtotal;
    private BigDecimal total;
    private LocalDateTime createdAt;
    private LocalDateTime deliveredAt;
    private StoreBrief store;

    @Data
    @Builder
    public static class StoreBrief {
        private Long id;
        private String code;
        private String name;
        private String phone;
        private String mapsUrl;
    }

    public static DeliveryOrderResponse from(Order order) {
        if (order == null) {
            return null;
        }
        StoreBrief storeBrief = null;
        if (order.getStore() != null) {
            var s = order.getStore();
            storeBrief = StoreBrief.builder()
                    .id(s.getId())
                    .code(s.getCode())
                    .name(s.getName())
                    .phone(s.getPhone())
                    .mapsUrl(s.getMapsUrl())
                    .build();
        }
        return DeliveryOrderResponse.builder()
                .id(order.getId())
                .orderNumber(order.getOrderNumber())
                .status(order.getStatus() != null ? order.getStatus().name() : null)
                .fulfillmentType(order.getFulfillmentType() != null ? order.getFulfillmentType().name() : "DELIVERY")
                .deliveryType(order.getDeliveryType())
                .scheduledTime(order.getScheduledTime())
                .customerName(order.getCustomerName())
                .customerPhone(order.getCustomerPhone())
                .customerAddress(order.getCustomerAddress())
                .customerNotes(order.getCustomerNotes())
                .customerLatitude(order.getCustomerLatitude())
                .customerLongitude(order.getCustomerLongitude())
                .manualLocationLink(order.getManualLocationLink())
                .deliveryCost(order.getDeliveryCost())
                .distance(order.getDistance())
                .subtotal(order.getSubtotal())
                .total(order.getTotal())
                .createdAt(order.getCreatedAt())
                .deliveredAt(order.getDeliveredAt())
                .store(storeBrief)
                .build();
    }
}
