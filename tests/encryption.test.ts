import { describe, it, expect } from "vite-plus/test";
import { Encryptor } from "../src/helpers/encryption.ts";

describe("Encryptor", () => {
  it("round-trips a string", () => {
    const encryptor = new Encryptor("secret");

    expect(encryptor.decryptString(encryptor.encryptString("héllo wörld"))).toBe("héllo wörld");
  });

  it("does not leak the plaintext and uses a random IV", () => {
    const encryptor = new Encryptor("secret");
    const a = encryptor.encryptString("plaintext");
    const b = encryptor.encryptString("plaintext");

    expect(a).not.toContain("plaintext");
    expect(a).not.toBe(b);
  });

  it("decrypts across instances with the same password", () => {
    const encrypted = new Encryptor("secret").encryptString("value");

    expect(new Encryptor("secret").decryptString(encrypted)).toBe("value");
  });

  it("throws with the wrong password", () => {
    const encrypted = new Encryptor("right").encryptString("value");

    expect(() => new Encryptor("wrong").decryptString(encrypted)).toThrow();
  });

  it("throws on tampered data", () => {
    const encryptor = new Encryptor("secret");
    const data = Buffer.from(encryptor.encryptString("value"), "base64url");
    data[data.length - 1] ^= 1;

    expect(() => encryptor.decryptString(data.toString("base64url"))).toThrow();
  });
});
