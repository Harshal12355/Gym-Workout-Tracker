import { describe, expect, it } from "vitest";
import { parseIngredientLine } from "../src/domain/foodParse";

function one(text: string) {
  const items = parseIngredientLine(text);
  expect(items).toHaveLength(1);
  return items[0]!;
}

describe("parseIngredientLine", () => {
  it("reads a weight before the food", () => {
    expect(one("200 g chicken breast")).toMatchObject({
      amount: 200,
      unit: "g",
      grams: 200,
      query: "chicken breast",
    });
  });
  it("reads a weight without a space", () => {
    expect(one("200g rice")).toMatchObject({ amount: 200, unit: "g" });
  });
  it("reads the weight after the food", () => {
    expect(one("chicken breast 200g")).toMatchObject({
      grams: 200,
      query: "chicken breast",
    });
  });
  it("reads a trailing weight with a space and word unit", () => {
    expect(one("rice 150 grams")).toMatchObject({ grams: 150, query: "rice" });
  });
  it("keeps cups for portion matching", () => {
    const item = one("1.5 cups rice");
    expect(item).toMatchObject({ amount: 1.5, unit: "cup", query: "rice" });
    expect(item.grams).toBeUndefined();
  });
  it("treats a bare count as no unit", () => {
    expect(one("1 egg")).toMatchObject({ amount: 1, unit: null, query: "egg" });
  });
  it("keeps the plural food name when the word is not a unit", () => {
    expect(one("2 eggs")).toMatchObject({
      amount: 2,
      unit: null,
      query: "eggs",
    });
  });
  it("understands unicode fractions", () => {
    expect(one("½ avocado")).toMatchObject({ amount: 0.5, query: "avocado" });
    expect(one("¾ cup oats")).toMatchObject({
      amount: 0.75,
      unit: "cup",
      query: "oats",
    });
  });
  it("understands mixed numbers", () => {
    expect(one("1½ cups milk")).toMatchObject({ amount: 1.5, unit: "cup" });
    expect(one("1 1/2 cups milk")).toMatchObject({ amount: 1.5, unit: "cup" });
  });
  it("understands slash fractions", () => {
    expect(one("1/4 tsp salt")).toMatchObject({
      amount: 0.25,
      unit: "tsp",
      query: "salt",
    });
  });
  it("reads a decimal comma", () => {
    expect(one("1,5 cups rice")).toMatchObject({ amount: 1.5, unit: "cup" });
    expect(one("0,5 kg oats")).toMatchObject({ grams: 500 });
  });
  it("converts kg, oz and lb to grams", () => {
    expect(one("1 kg potatoes").grams).toBe(1000);
    expect(one("4 oz salmon").grams).toBeCloseTo(113.398, 3);
    expect(one("1 lb beef").grams).toBeCloseTo(453.592, 3);
  });
  it("accepts unit aliases", () => {
    expect(one("2 tablespoons peanut butter")).toMatchObject({
      unit: "tbsp",
      query: "peanut butter",
    });
    expect(one("2 tbsp peanut butter")).toMatchObject({
      amount: 2,
      unit: "tbsp",
    });
    expect(one("3 teaspoons sugar")).toMatchObject({ unit: "tsp" });
    expect(one("250 ml milk")).toMatchObject({ unit: "ml", query: "milk" });
    expect(one("2 pieces toast")).toMatchObject({
      unit: "piece",
      query: "toast",
    });
  });
  it("drops 'of' after the unit", () => {
    expect(one("2 cups of rice")).toMatchObject({ unit: "cup", query: "rice" });
  });
  it("is case-insensitive", () => {
    expect(one("200 G Chicken Breast")).toMatchObject({
      grams: 200,
      query: "chicken breast",
    });
  });
  it("splits on commas, semicolons, newlines and 'and'", () => {
    const items = parseIngredientLine(
      "200 g chicken; 1 cup rice, 2 eggs\n10 g olive oil and 1 banana",
    );
    expect(items.map((i) => i.query)).toEqual([
      "chicken",
      "rice",
      "eggs",
      "olive oil",
      "banana",
    ]);
  });
  it("does not split a decimal comma", () => {
    expect(parseIngredientLine("1,5 cups rice, 1 egg")).toHaveLength(2);
  });
  it("defaults to one when no amount is given", () => {
    expect(one("banana")).toMatchObject({
      amount: 1,
      unit: null,
      query: "banana",
    });
  });
  it("keeps the raw text of each item", () => {
    expect(
      parseIngredientLine("10 g olive oil, 1 egg").map((i) => i.raw),
    ).toEqual(["10 g olive oil", "1 egg"]);
  });
  it("returns nothing for empty or amount-only input", () => {
    expect(parseIngredientLine("")).toEqual([]);
    expect(parseIngredientLine(" , ; ")).toEqual([]);
    expect(parseIngredientLine("200g")).toHaveLength(0);
  });
  it("handles extra whitespace", () => {
    expect(one("  200   g    chicken   breast ")).toMatchObject({
      grams: 200,
      query: "chicken breast",
    });
  });
});
