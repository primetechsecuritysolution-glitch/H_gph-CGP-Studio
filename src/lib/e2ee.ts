/**
 * End-to-End Encryption (E2EE) Client-Side Cryptographic Engine
 * Uses Web Crypto API: AES-256-GCM + PBKDF2 (310,000 iterations, SHA-256)
 * All plaintext secrets and decrypted records remain strictly in memory.
 */

export interface EncryptedEnvelope {
  id: string;
  algorithm: "AES-256-GCM";
  ivBase64: string;
  ciphertextBase64: string;
  createdAt: string;
  regimeHint: "strictly_convex" | "non_convex" | "custom";
}

export interface VaultMetadata {
  mode: "ephemeral" | "passphrase";
  saltBase64?: string;
  verifierHash?: string;
  fingerprint: string;
  iterations: number;
}

const PBKDF2_ITERATIONS = 310_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await window.crypto.subtle.digest(
    "SHA-256",
    toArrayBuffer(encoder.encode(input))
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function generateEphemeralSessionKey(): Promise<{
  key: CryptoKey;
  metadata: VaultMetadata;
}> {
  const key = await window.crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
  const exported = await window.crypto.subtle.exportKey("raw", key);
  const rawHex = Array.from(new Uint8Array(exported))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const fp = (await sha256Hex(rawHex)).slice(0, 16);

  // Re-import as non-extractable runtime key
  const runtimeKey = await window.crypto.subtle.importKey(
    "raw",
    exported,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );

  return {
    key: runtimeKey,
    metadata: {
      mode: "ephemeral",
      fingerprint: fp,
      iterations: 0,
    },
  };
}

export async function derivePassphraseKey(
  passphrase: string,
  existingSaltBase64?: string
): Promise<{
  key: CryptoKey;
  saltBase64: string;
  verifierHash: string;
  fingerprint: string;
}> {
  const saltBytes = existingSaltBase64
    ? base64ToBytes(existingSaltBase64)
    : window.crypto.getRandomValues(new Uint8Array(16));
  const saltBase64 = bytesToBase64(saltBytes);

  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    toArrayBuffer(encoder.encode(passphrase)),
    "PBKDF2",
    false,
    ["deriveBits", "deriveKey"]
  );

  // Derive 512 bits: 256 for AES-GCM key + 256 for verifier/fingerprint
  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: toArrayBuffer(saltBytes),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    512
  );

  const fullBytes = new Uint8Array(derivedBits);
  const aesKeyBytes = fullBytes.slice(0, 32);
  const verifierBytes = fullBytes.slice(32, 64);

  const key = await window.crypto.subtle.importKey(
    "raw",
    toArrayBuffer(aesKeyBytes),
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );

  const verifierDigest = await window.crypto.subtle.digest(
    "SHA-256",
    toArrayBuffer(verifierBytes)
  );
  const verifierHash = Array.from(new Uint8Array(verifierDigest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return {
    key,
    saltBase64,
    verifierHash,
    fingerprint: verifierHash.slice(0, 16),
  };
}

export async function encryptPayload<T>(
  key: CryptoKey,
  data: T,
  id: string,
  regimeHint: EncryptedEnvelope["regimeHint"] = "custom"
): Promise<EncryptedEnvelope> {
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const plaintext = encoder.encode(JSON.stringify(data));

  const ciphertextBuffer = await window.crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      tagLength: 128,
    },
    key,
    toArrayBuffer(plaintext)
  );

  return {
    id,
    algorithm: "AES-256-GCM",
    ivBase64: bytesToBase64(iv),
    ciphertextBase64: bytesToBase64(new Uint8Array(ciphertextBuffer)),
    createdAt: new Date().toISOString(),
    regimeHint,
  };
}

export async function decryptPayload<T>(
  key: CryptoKey,
  envelope: EncryptedEnvelope
): Promise<T> {
  const iv = base64ToBytes(envelope.ivBase64);
  const ciphertext = base64ToBytes(envelope.ciphertextBase64);

  const plaintextBuffer = await window.crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      tagLength: 128,
    },
    key,
    toArrayBuffer(ciphertext)
  );

  return JSON.parse(decoder.decode(plaintextBuffer)) as T;
}
