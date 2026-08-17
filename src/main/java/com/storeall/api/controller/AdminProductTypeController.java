package com.storeall.api.controller;

import java.util.List;
import java.util.Map;

import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.storeall.api.dto.ProductTypeRequest;
import com.storeall.api.dto.ProductTypeResponse;
import com.storeall.api.dto.StoreProductTypesAssignRequest;
import com.storeall.api.service.ProductTypeService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * Super admin : catalogue des types de produits + assignation aux boutiques.
 */
@CrossOrigin(origins = "*", maxAge = 3600)
@RestController
@RequestMapping("/api/super/product-types")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@RequiredArgsConstructor
public class AdminProductTypeController {

    private final ProductTypeService productTypeService;
    private final ObjectMapper objectMapper;

    @GetMapping
    public ResponseEntity<List<ProductTypeResponse>> list() {
        return ResponseEntity.ok(productTypeService.listAll());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ProductTypeResponse> get(@PathVariable Long id) {
        return ResponseEntity.ok(productTypeService.getById(id));
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ProductTypeResponse> create(
            @RequestPart("type") String typeJson,
            @RequestPart(value = "templatePdf", required = false) MultipartFile templatePdf)
            throws JsonProcessingException {
        ProductTypeRequest body = objectMapper.readValue(typeJson, ProductTypeRequest.class);
        return ResponseEntity.ok(productTypeService.create(body, templatePdf));
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ProductTypeResponse> createJson(@Valid @RequestBody ProductTypeRequest body) {
        return ResponseEntity.ok(productTypeService.create(body, null));
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ProductTypeResponse> update(
            @PathVariable Long id,
            @RequestPart("type") String typeJson,
            @RequestPart(value = "templatePdf", required = false) MultipartFile templatePdf)
            throws JsonProcessingException {
        ProductTypeRequest body = objectMapper.readValue(typeJson, ProductTypeRequest.class);
        return ResponseEntity.ok(productTypeService.update(id, body, templatePdf));
    }

    @PutMapping(value = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ProductTypeResponse> updateJson(
            @PathVariable Long id,
            @Valid @RequestBody ProductTypeRequest body) {
        return ResponseEntity.ok(productTypeService.update(id, body, null));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        productTypeService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/pdf-template")
    public ResponseEntity<Resource> downloadTemplate(@PathVariable Long id) {
        Resource resource = productTypeService.loadTypeTemplate(id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"type-template.pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(resource);
    }

    @GetMapping("/by-store/{storeId}")
    public ResponseEntity<List<ProductTypeResponse>> listForStore(@PathVariable Long storeId) {
        return ResponseEntity.ok(productTypeService.listAssignedForStoreIncludingInactive(storeId));
    }

    @PutMapping("/by-store/{storeId}")
    public ResponseEntity<List<ProductTypeResponse>> assignToStore(
            @PathVariable Long storeId,
            @Valid @RequestBody StoreProductTypesAssignRequest body) {
        return ResponseEntity.ok(productTypeService.replaceStoreAssignments(storeId, body.getProductTypeIds()));
    }

    @GetMapping("/meta/kinds")
    public ResponseEntity<Map<String, Object>> kinds() {
        return ResponseEntity.ok(Map.of(
                "kinds", List.of("STANDARD", "CUSTOM"),
                "note", "CUSTOM exige un PDF AcroForm ; STANDARD = champs classiques."));
    }
}
