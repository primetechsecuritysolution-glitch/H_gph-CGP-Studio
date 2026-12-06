import crypto from "node:crypto";
import type { Response } from "express";
import {
  ASCII_PROTOCOL_HEADER,
  IP_OWNER,
} from "../config/constants.ts";

export function isSafeHttpUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== "string") return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function computeProvenanceHash(record: Record<string, unknown>): string {
  const sortedKeys = Object.keys(record).sort();
  const canonicalObj: Record<string, unknown> = {};
  for (const key of sortedKeys) {
    canonicalObj[key] = record[key];
  }
  const canonical = JSON.stringify(canonicalObj);
  return crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function applyProvenanceHeaders(
  res: Response,
  provenanceHash: string,
  meta?: {
    regime?: string;
    equationMode?: string;
    routeTaken?: string;
  }
): void {
  res.setHeader("X-GPH-IP-Holder", IP_OWNER);
  res.setHeader("X-GPH-Protocol", ASCII_PROTOCOL_HEADER);
  res.setHeader("X-GPH-Provenance-SHA256", provenanceHash);
  if (meta?.regime) {
    res.setHeader("X-GPH-Manifold-Regime", meta.regime);
  }
  if (meta?.equationMode) {
    res.setHeader("X-GPH-Equation-Mode", meta.equationMode);
  }
  if (meta?.routeTaken) {
    res.setHeader("X-GPH-Route-Taken", meta.routeTaken);
  }
}
