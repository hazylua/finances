import { err, ok, type Result } from "./result";

export type SecretBox = {
  seal: (plaintext: string, context: string) => Promise<string>;
  open: (sealed: string, context: string) => Promise<Result<string, "invalid">>;
};

export async function createSecretBox(base64Key: string): Promise<SecretBox> {
  const raw = fromBase64(base64Key.trim());
  if (raw === undefined || raw.length !== 32) {
    throw new Error("The encryption key must be 32 bytes in base64 (openssl rand -base64 32)");
  }
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  const encoder = new TextEncoder();

  return {
    async seal(plaintext, context) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
        key,
        encoder.encode(plaintext),
      );
      return `v1.${toBase64Url(iv)}.${toBase64Url(new Uint8Array(ciphertext))}`;
    },

    async open(sealed, context) {
      const [version, iv, ciphertext] = sealed.split(".");
      const ivBytes = iv === undefined ? undefined : fromBase64(iv);
      const data = ciphertext === undefined ? undefined : fromBase64(ciphertext);
      if (version !== "v1" || ivBytes === undefined || data === undefined) {
        return err("invalid");
      }
      try {
        const plaintext = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: ivBytes, additionalData: encoder.encode(context) },
          key,
          data,
        );
        return ok(new TextDecoder().decode(plaintext));
      } catch {
        return err("invalid");
      }
    },
  };
}

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> | undefined {
  try {
    const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return undefined;
  }
}
