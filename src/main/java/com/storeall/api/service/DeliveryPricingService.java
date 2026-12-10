package com.storeall.api.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;

import com.storeall.api.repository.StoreRepository;

/**
 * Recalcule frais de livraison côté serveur (tranches distance + surcharges),
 * aligné sur la logique vitrine Checkout.
 */
@Service
public class DeliveryPricingService {

    private static final Pattern LAT_LNG = Pattern.compile(
            "(-?\\d+(?:\\.\\d+)?)\\s*,\\s*(-?\\d+(?:\\.\\d+)?)");
    private static final Pattern MAPS_AT = Pattern.compile(
            "@(-?\\d+(?:\\.\\d+)?),(-?\\d+(?:\\.\\d+)?)");
    private static final Pattern MAPS_Q = Pattern.compile(
            "[?&](?:q|query)=(-?\\d+(?:\\.\\d+)?),(-?\\d+(?:\\.\\d+)?)");
    private static final double ROAD_FACTOR = 1.30;

    private final AppSettingService appSettingService;
    private final StoreRepository storeRepository;

    public DeliveryPricingService(AppSettingService appSettingService, StoreRepository storeRepository) {
        this.appSettingService = appSettingService;
        this.storeRepository = storeRepository;
    }

    public record DeliveryQuote(BigDecimal distanceKm, BigDecimal deliveryCost) {}

    public DeliveryQuote quote(Long storeId, BigDecimal customerLat, BigDecimal customerLng, String deliveryType) {
        BigDecimal distance = null;
        Optional<double[]> storeCoords = resolveStoreCoordinates(storeId);
        if (storeCoords.isPresent() && customerLat != null && customerLng != null) {
            double roadKm = haversineKm(
                    storeCoords.get()[0], storeCoords.get()[1],
                    customerLat.doubleValue(), customerLng.doubleValue()) * ROAD_FACTOR;
            distance = BigDecimal.valueOf(roadKm).setScale(2, RoundingMode.HALF_UP);
        }

        int base = parseIntSetting(storeId, "dist_tier_3_price", 3500);
        if (distance != null) {
            double d = distance.doubleValue();
            double d1 = parseDoubleSetting(storeId, "dist_tier_1_limit", 5);
            double d2 = parseDoubleSetting(storeId, "dist_tier_2_limit", 10);
            int p1 = parseIntSetting(storeId, "dist_tier_1_price", 1000);
            int p2 = parseIntSetting(storeId, "dist_tier_2_price", 2000);
            if (d <= d1) {
                base = p1;
            } else if (d <= d2) {
                base = p2;
            }
        }

        String type = deliveryType == null ? "STANDARD" : deliveryType.trim().toUpperCase(Locale.ROOT);
        int surcharge = 0;
        if ("EXPRESS".equals(type)) {
            surcharge = parseIntSetting(storeId, "express_surcharge", 1000);
        } else if ("PROGRAMMER".equals(type)) {
            surcharge = parseIntSetting(storeId, "scheduled_surcharge", 500);
        }

        return new DeliveryQuote(distance, BigDecimal.valueOf(base + surcharge));
    }

    private Optional<double[]> resolveStoreCoordinates(Long storeId) {
        if (storeId == null) {
            return Optional.empty();
        }
        Optional<String> loc = appSettingService.getSettingValueForStore(storeId, "store_location");
        Optional<double[]> fromLoc = loc.flatMap(this::parseCoordinates);
        if (fromLoc.isPresent()) {
            return fromLoc;
        }
        return storeRepository.findById(storeId)
                .map(s -> s.getMapsUrl())
                .flatMap(this::parseCoordinates);
    }

    private Optional<double[]> parseCoordinates(String raw) {
        if (raw == null || raw.isBlank()) {
            return Optional.empty();
        }
        String s = raw.trim();
        Matcher m = LAT_LNG.matcher(s);
        if (m.find() && !s.contains("http")) {
            return Optional.of(new double[] { Double.parseDouble(m.group(1)), Double.parseDouble(m.group(2)) });
        }
        Matcher at = MAPS_AT.matcher(s);
        if (at.find()) {
            return Optional.of(new double[] { Double.parseDouble(at.group(1)), Double.parseDouble(at.group(2)) });
        }
        Matcher q = MAPS_Q.matcher(s);
        if (q.find()) {
            return Optional.of(new double[] { Double.parseDouble(q.group(1)), Double.parseDouble(q.group(2)) });
        }
        return Optional.empty();
    }

    private static double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        final double R = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    private int parseIntSetting(Long storeId, String key, int fallback) {
        return appSettingService.getSettingValueForStore(storeId, key)
                .map(v -> {
                    try {
                        return Integer.parseInt(v.trim());
                    } catch (Exception e) {
                        return fallback;
                    }
                })
                .orElse(fallback);
    }

    private double parseDoubleSetting(Long storeId, String key, double fallback) {
        return appSettingService.getSettingValueForStore(storeId, key)
                .map(v -> {
                    try {
                        return Double.parseDouble(v.trim().replace(',', '.'));
                    } catch (Exception e) {
                        return fallback;
                    }
                })
                .orElse(fallback);
    }
}
