import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./firebase";
import type { EncryptedEnvelope, VaultMetadata } from "./e2ee";

export interface CloudExecutionEnvelope extends EncryptedEnvelope {
  equationMode: string;
  provenanceSha256: string;
}

export async function loadCloudVaultConfig(
  uid: string
): Promise<VaultMetadata | null> {
  const path = `users/${uid}/vault/config`;
  try {
    const snap = await getDoc(doc(db, "users", uid, "vault", "config"));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      mode: data.mode === "passphrase" ? "passphrase" : "ephemeral",
      saltBase64:
        typeof data.saltBase64 === "string" ? data.saltBase64 : undefined,
      verifierHash:
        typeof data.verifierHash === "string" ? data.verifierHash : undefined,
      fingerprint: String(data.fingerprint ?? ""),
      iterations: Number(data.iterations ?? 0),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudVaultConfig(
  uid: string,
  meta: VaultMetadata
): Promise<void> {
  const path = `users/${uid}/vault/config`;
  try {
    const payload: Record<string, unknown> = {
      ownerUid: uid,
      mode: meta.mode,
      fingerprint: meta.fingerprint,
      iterations: meta.iterations,
      updatedAt: serverTimestamp(),
    };
    if (meta.saltBase64) payload.saltBase64 = meta.saltBase64;
    if (meta.verifierHash) payload.verifierHash = meta.verifierHash;

    await setDoc(doc(db, "users", uid, "vault", "config"), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudRecords(
  uid: string,
  maxRecords = 50
): Promise<CloudExecutionEnvelope[]> {
  const path = `users/${uid}/records`;
  try {
    const q = query(
      collection(db, "users", uid, "records"),
      where("ownerUid", "==", uid),
      orderBy("createdAt", "desc"),
      limit(maxRecords)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => {
      const data = d.data();
      const createdAtVal =
        data.createdAt instanceof Timestamp
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();

      return {
        id: d.id,
        algorithm: "AES-256-GCM",
        ivBase64: String(data.ivBase64 ?? ""),
        ciphertextBase64: String(data.ciphertextBase64 ?? ""),
        createdAt: createdAtVal,
        regimeHint:
          data.regimeHint === "strictly_convex" ||
          data.regimeHint === "non_convex"
            ? data.regimeHint
            : "custom",
        equationMode: String(data.equationMode ?? "linear_differential_cgp"),
        provenanceSha256: String(data.provenanceSha256 ?? ""),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudRecord(
  uid: string,
  envelope: EncryptedEnvelope,
  equationMode: string,
  provenanceSha256: string
): Promise<void> {
  const path = `users/${uid}/records/${envelope.id}`;
  try {
    await setDoc(doc(db, "users", uid, "records", envelope.id), {
      ownerUid: uid,
      algorithm: envelope.algorithm,
      ivBase64: envelope.ivBase64,
      ciphertextBase64: envelope.ciphertextBase64,
      regimeHint: envelope.regimeHint,
      equationMode,
      provenanceSha256,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface RekeyRecordPayload {
  envelope: EncryptedEnvelope;
  equationMode: string;
  provenanceSha256: string;
}

export async function rekeyCloudVault(
  uid: string,
  meta: VaultMetadata,
  records: RekeyRecordPayload[]
): Promise<void> {
  const path = `users/${uid}/vault/config`;
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, "users", uid, "records"),
        where("ownerUid", "==", uid)
      )
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));

    const batch = writeBatch(db);
    const configPayload: Record<string, unknown> = {
      ownerUid: uid,
      mode: meta.mode,
      fingerprint: meta.fingerprint,
      iterations: meta.iterations,
      updatedAt: serverTimestamp(),
    };
    if (meta.saltBase64) configPayload.saltBase64 = meta.saltBase64;
    if (meta.verifierHash) configPayload.verifierHash = meta.verifierHash;

    batch.set(doc(db, "users", uid, "vault", "config"), configPayload);

    for (const { envelope, equationMode, provenanceSha256 } of records) {
      const recordRef = doc(db, "users", uid, "records", envelope.id);
      if (existingIds.has(envelope.id)) {
        batch.update(recordRef, {
          ivBase64: envelope.ivBase64,
          ciphertextBase64: envelope.ciphertextBase64,
          regimeHint: envelope.regimeHint,
        });
      } else if (/^[a-f0-9]{64}$/.test(provenanceSha256)) {
        batch.set(recordRef, {
          ownerUid: uid,
          algorithm: envelope.algorithm,
          ivBase64: envelope.ivBase64,
          ciphertextBase64: envelope.ciphertextBase64,
          regimeHint: envelope.regimeHint,
          equationMode,
          provenanceSha256,
          createdAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearCloudRecords(
  uid: string,
  recordIds: string[]
): Promise<void> {
  if (!recordIds.length) return;
  const path = `users/${uid}/records`;
  try {
    const batch = writeBatch(db);
    for (const id of recordIds) {
      batch.delete(doc(db, "users", uid, "records", id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
