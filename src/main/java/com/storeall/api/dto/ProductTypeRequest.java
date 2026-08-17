package com.storeall.api.dto;

import com.storeall.api.entity.ProductTypeKind;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class ProductTypeRequest {

    /**
     * Optionnel : généré automatiquement depuis {@link #name} à la création.
     */
    @Size(max = 64)
    private String code;

    @NotBlank
    @Size(max = 120)
    private String name;

    /**
     * Optionnel à la création : forcé à {@link ProductTypeKind#CUSTOM}
     * (le type STANDARD est seedé, pas créé via l'UI).
     */
    private ProductTypeKind kind;

    private String description;

    private Boolean active;

    /** Édition : supprimer le PDF AcroForm du type. */
    private boolean removeTemplatePdf;
}
