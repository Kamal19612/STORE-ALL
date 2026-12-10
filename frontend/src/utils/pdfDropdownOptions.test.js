import { describe, expect, it } from "vitest";
import {
  allowedOptionsMapsEqual,
  applyPdfDropdownFilters,
  compactPdfDropdownAllowedOptions,
  initialCheckedOptions,
  visiblePdfDropdownOptions,
} from "./pdfDropdownOptions";

const taille = { name: "Taille", kind: "dropdown", options: ["36", "38", "40"] };

describe("pdfDropdownOptions", () => {
  it("visiblePdfDropdownOptions shows all when nothing selected", () => {
    expect(visiblePdfDropdownOptions(["36", "38", "40"], undefined)).toEqual(["36", "38", "40"]);
    expect(visiblePdfDropdownOptions(["36", "38", "40"], [])).toEqual(["36", "38", "40"]);
  });

  it("visiblePdfDropdownOptions filters a subset", () => {
    expect(visiblePdfDropdownOptions(["36", "38", "40"], ["38"])).toEqual(["38"]);
  });

  it("visiblePdfDropdownOptions falls back to all if filter matches nothing", () => {
    expect(visiblePdfDropdownOptions(["36", "38"], ["99"])).toEqual(["36", "38"]);
  });

  it("compact omits full selection and empty selection", () => {
    expect(
      compactPdfDropdownAllowedOptions([taille], { Taille: ["36", "38", "40"] }),
    ).toEqual({});
    expect(compactPdfDropdownAllowedOptions([taille], { Taille: [] })).toEqual({});
    expect(compactPdfDropdownAllowedOptions([taille], { Taille: ["38"] })).toEqual({
      Taille: ["38"],
    });
  });

  it("initialCheckedOptions checks all by default", () => {
    expect(initialCheckedOptions(taille, {})).toEqual(["36", "38", "40"]);
    expect(initialCheckedOptions(taille, { Taille: ["38"] })).toEqual(["38"]);
  });

  it("applyPdfDropdownFilters ignores non-dropdown fields", () => {
    const fields = [
      { name: "Nom", kind: "text", options: [] },
      taille,
      { name: "Couleur", kind: "select", options: ["Rouge", "Bleu"] },
    ];
    const next = applyPdfDropdownFilters(fields, { Taille: ["38"], Couleur: ["Rouge"] });
    expect(next[0]).toEqual(fields[0]);
    expect(next[1].options).toEqual(["38"]);
    expect(next[2].options).toEqual(["Rouge", "Bleu"]);
  });

  it("allowedOptionsMapsEqual", () => {
    expect(allowedOptionsMapsEqual({}, {})).toBe(true);
    expect(allowedOptionsMapsEqual({ Taille: ["38"] }, { Taille: ["38"] })).toBe(true);
    expect(allowedOptionsMapsEqual({ Taille: ["38"] }, { Taille: ["40"] })).toBe(false);
  });
});
