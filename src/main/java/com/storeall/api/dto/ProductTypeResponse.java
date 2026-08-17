package com.storeall.api.dto;

import com.storeall.api.entity.ProductType;
import com.storeall.api.entity.ProductTypeKind;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductTypeResponse {

    private Long id;
    private String code;
    private String name;
    private ProductTypeKind kind;
    private String description;
    private boolean active;
    private boolean hasAcroFormTemplate;
    /** Nom fichier PDF pour l'UI admin (jamais l'URL privée). */
    private String templatePdfName;

    public static ProductTypeResponse fromEntity(ProductType type, String templatePdfName) {
        if (type == null) {
            return null;
        }
        return ProductTypeResponse.builder()
                .id(type.getId())
                .code(type.getCode())
                .name(type.getName())
                .kind(type.getKind())
                .description(type.getDescription())
                .active(type.isActive())
                .hasAcroFormTemplate(type.hasAcroFormTemplate())
                .templatePdfName(templatePdfName)
                .build();
    }
}
