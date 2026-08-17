package com.storeall.api.dto;

import java.util.List;

import jakarta.validation.constraints.NotEmpty;
import lombok.Data;

/**
 * Requête d'actions groupées sur le catalogue produits (manager).
 */
@Data
public class ProductBulkActionRequest {

    @NotEmpty(message = "Au moins un identifiant produit est requis")
    private List<Long> ids;

    /** Utilisé par {@code bulk-status} : true = activer, false = archiver. */
    private Boolean active;
}
