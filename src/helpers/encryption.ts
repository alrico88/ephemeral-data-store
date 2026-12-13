import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const KEY_LENGTH = 32;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
// The password is a server-side secret, so a fixed salt is acceptable here:
// it lets the key be derived once per instance instead of once per operation.
const KEY_SALT = "ephemeral-data-store";

/**
 * AES-256-GCM encryption. Output is base64url of `iv | authTag | ciphertext`.
 * Decrypting with the wrong password or tampered data throws.
 */
export class Encryptor {
  private key: Buffer;

  public constructor(password: string) {
    this.key = scryptSync(password, KEY_SALT, KEY_LENGTH);
  }

  encryptString(str: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(str, "utf8"), cipher.final()]);

    return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
  }

  decryptString(str: string): string {
    const data = Buffer.from(str, "base64url");
    const iv = data.subarray(0, IV_LENGTH);
    const tag = data.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
    const ciphertext = data.subarray(IV_LENGTH + TAG_LENGTH);

    const decipher = createDecipheriv(ALGORITHM, this.key, iv);
    decipher.setAuthTag(tag);

    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  }
}
