import { describe, expect, it } from "vitest";
import {
  formatProductDetailPrice,
  getProductDetailAvailability,
} from "./ProductDetailPreview";

describe("ProductDetailPreview helpers", () => {
  it("formatProductDetailPrice formats safely", () => {
    expect(formatProductDetailPrice(2500)).toBe("2 500 FCFA");
    expect(formatProductDetailPrice(null)).toBe("— FCFA");
  });

  it("getProductDetailAvailability derives purchasable state", () => {
    expect(
      getProductDetailAvailability({
        active: true,
        purchaseAllowed: true,
        stock: 3,
      }).canPurchase,
    ).toBe(true);

    expect(
      getProductDetailAvailability({
        active: true,
        purchaseAllowed: true,
        stock: 0,
      }).isRuptureOnly,
    ).toBe(true);

    expect(
      getProductDetailAvailability({
        active: false,
        purchaseAllowed: true,
        stock: 10,
      }).isArchived,
    ).toBe(true);
  });
});
