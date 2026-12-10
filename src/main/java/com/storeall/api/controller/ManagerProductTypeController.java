package com.storeall.api.controller;

import java.util.List;

import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.storeall.api.dto.ProductTypeResponse;
import com.storeall.api.service.ProductTypeService;

import lombok.RequiredArgsConstructor;

/**
 * Manager : types de produits autorisés pour sa boutique uniquement.
 */
@CrossOrigin(origins = "*", maxAge = 3600)
@RestController
@RequestMapping("/api/manager/{storeId}/product-types")
@PreAuthorize("hasAnyRole('SUPER_ADMIN', 'MANAGER')")
@RequiredArgsConstructor
public class ManagerProductTypeController {

    private final ProductTypeService productTypeService;

    @GetMapping
    public ResponseEntity<List<ProductTypeResponse>> listAssigned(@PathVariable Long storeId) {
        return ResponseEntity.ok(productTypeService.listAssignedForStore(storeId));
    }

    @GetMapping("/{typeId}/pdf-template")
    public ResponseEntity<Resource> downloadAssignedTemplate(
            @PathVariable Long storeId,
            @PathVariable Long typeId) {
        Resource resource = productTypeService.loadAssignedTypeTemplate(storeId, typeId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"type-template.pdf\"")
                .header(HttpHeaders.CACHE_CONTROL, "no-store")
                .contentType(MediaType.APPLICATION_PDF)
                .body(resource);
    }
}
