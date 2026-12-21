import { describe, expect, it } from "vitest";
import { isTransient, retryOnce } from "../../src/lib/model.js";

describe("isTransient", () => {
  it.each([
    '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}',
    "429 RESOURCE_EXHAUSTED",
  ])("trata como temporário: %s", (m) => expect(isTransient(new Error(m))).toBe(true));

  it.each(['{"error":{"code":404,"message":"model not found"}}', '{"error":{"code":400,"status":"INVALID_ARGUMENT"}}', "Tempo esgotado"])(
    "não repete: %s",
    (m) => expect(isTransient(new Error(m))).toBe(false),
  );
});

describe("retryOnce", () => {
  it("tenta de novo uma vez em falha temporária", async () => {
    let n = 0;
    const out = await retryOnce(async () => {
      n++;
      if (n === 1) throw new Error("503 UNAVAILABLE");
      return "ok";
    }, 1);
    expect(out).toBe("ok");
    expect(n).toBe(2);
  });

  it("não repete erro permanente", async () => {
    let n = 0;
    await expect(retryOnce(async () => { n++; throw new Error("400 INVALID_ARGUMENT"); }, 1)).rejects.toThrow();
    expect(n).toBe(1);
  });

  it("desiste depois da segunda falha", async () => {
    let n = 0;
    await expect(retryOnce(async () => { n++; throw new Error("503"); }, 1)).rejects.toThrow();
    expect(n).toBe(2);
  });
});
