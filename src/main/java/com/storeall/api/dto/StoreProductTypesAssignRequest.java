package com.storeall.api.dto;

import java.util.List;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class StoreProductTypesAssignRequest {

    /** Liste des IDs de types autorisés pour la boutique (remplace l'affectation précédente). */
    @NotNull
    private List<Long> productTypeIds;
}
