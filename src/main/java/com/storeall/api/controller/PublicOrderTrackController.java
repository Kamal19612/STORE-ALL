package com.storeall.api.controller;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.storeall.api.dto.PublicOrderTrackResponse;
import com.storeall.api.service.OrderService;

@RestController
@RequestMapping("/api/public/orders")
public class PublicOrderTrackController {

    private final OrderService orderService;

    public PublicOrderTrackController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping("/{orderNumber}/track")
    public ResponseEntity<?> track(
            @PathVariable String orderNumber,
            @RequestParam("code") String code) {
        try {
            PublicOrderTrackResponse body = orderService.trackOrderPublic(orderNumber, code);
            return ResponseEntity.ok(body);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage() != null ? e.getMessage() : "Erreur"));
        }
    }
}
