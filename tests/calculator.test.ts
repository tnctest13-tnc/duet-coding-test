import { describe, expect, it } from "vitest";
import { add, subtract, multiply, divide, DivisionByZeroError } from "../src";

describe("add", () => {
  it("adds two positive numbers", () => {
    expect(add(2, 3)).toBe(5);
  });

  it("adds negative numbers", () => {
    expect(add(-2, -3)).toBe(-5);
  });

  it("adds decimals", () => {
    expect(add(0.1, 0.2)).toBeCloseTo(0.3);
  });
});

describe("subtract", () => {
  it("subtracts two numbers", () => {
    expect(subtract(10, 4)).toBe(6);
  });

  it("returns a negative result when b is larger", () => {
    expect(subtract(4, 10)).toBe(-6);
  });
});

describe("multiply", () => {
  it("multiplies two numbers", () => {
    expect(multiply(6, 7)).toBe(42);
  });

  it("returns zero when multiplying by zero", () => {
    expect(multiply(123, 0)).toBe(0);
  });

  it("handles negative numbers", () => {
    expect(multiply(-3, 4)).toBe(-12);
  });
});

describe("divide", () => {
  it("divides two numbers", () => {
    expect(divide(10, 2)).toBe(5);
  });

  it("returns a fractional result", () => {
    expect(divide(1, 4)).toBe(0.25);
  });

  it("divides zero by a non-zero number", () => {
    expect(divide(0, 5)).toBe(0);
  });

  it("throws DivisionByZeroError when dividing by zero", () => {
    expect(() => divide(10, 0)).toThrow(DivisionByZeroError);
    expect(() => divide(10, 0)).toThrow("Division by zero is not allowed");
  });

  it("throws DivisionByZeroError when dividing by negative zero", () => {
    expect(() => divide(10, -0)).toThrow(DivisionByZeroError);
  });

  it("throws DivisionByZeroError when dividing zero by zero", () => {
    expect(() => divide(0, 0)).toThrow(DivisionByZeroError);
  });
});

describe("input validation", () => {
  it("rejects NaN inputs", () => {
    expect(() => add(Number.NaN, 1)).toThrow(TypeError);
    expect(() => divide(1, Number.NaN)).toThrow(TypeError);
  });
});
