package com.storeall.api.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class PublicOrderTrackResponse {
    private String orderNumber;
    private String status;
    private String fulfillmentType;
    private String paymentStatus;
    private String paymentMethod;
    private BigDecimal total;
    private LocalDateTime createdAt;
    private LocalDateTime deliveredAt;
    private String storeCode;
    private String storeName;
}
