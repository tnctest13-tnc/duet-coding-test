/**
 * Error thrown when a division by zero is attempted.
 */
export class DivisionByZeroError extends Error {
  constructor(message = "Division by zero is not allowed") {
    super(message);
    this.name = "DivisionByZeroError";
  }
}

function assertNumber(value: number, name: string): void {
  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new TypeError(`${name} must be a valid number`);
  }
}

/** Returns the sum of a and b. */
export function add(a: number, b: number): number {
  assertNumber(a, "a");
  assertNumber(b, "b");
  return a + b;
}

/** Returns the difference of a and b (a - b). */
export function subtract(a: number, b: number): number {
  assertNumber(a, "a");
  assertNumber(b, "b");
  return a - b;
}

/** Returns the product of a and b. */
export function multiply(a: number, b: number): number {
  assertNumber(a, "a");
  assertNumber(b, "b");
  return a * b;
}

/**
 * Returns the quotient of a and b (a / b).
 * @throws {DivisionByZeroError} when b is 0 or -0.
 */
export function divide(a: number, b: number): number {
  assertNumber(a, "a");
  assertNumber(b, "b");
  if (b === 0) {
    throw new DivisionByZeroError();
  }
  return a / b;
}
