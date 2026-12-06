import React, { useState } from "react";
import {
  Lock,
  Unlock,
  Download,
  Trash2,
  Eye,
  EyeOff,
  Search,
  KeyRound,
  AlertTriangle,
  CheckCircle2,
  Cloud,
  LogIn,
  LogOut,
} from "lucide-react";
import type { EncryptedEnvelope, VaultMetadata } from "../lib/e2ee";
import type { TranslationStrings } from "../i18n/translations";

export interface DecryptedVaultRecord {
  id: string;
  prompt: string;
  responseText: string;
  regime: "strictly_convex" | "non_convex";
  equationMode: string;
  modelUsed: string;
  routeTaken: string;
  minEigenvalue: number;
  terminalState: number[];
  provenanceSha256: string;
  sources: Array<{ title: string; uri: string }>;
  searchQueries?: string[];
  timestamp: string;
}

interface VaultViewProps {
  t: TranslationStrings;
  isLocked: boolean;
  vaultMeta: VaultMetadata | null;
  envelopes: EncryptedEnvelope[];
  decryptedRecords: DecryptedVaultRecord[];
  unlockError: string | null;
  onUnlockWithPassphrase: (passphrase: string) => Promise<void>;
  onLockVault: () => void;
  onSetPersistentPassphrase: (passphrase: string) => Promise<void>;
  onExportEncrypted: () => void;
  onClearVault: () => void;
  userEmail: string | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const VaultView: React.FC<VaultViewProps> = ({
  t,
  isLocked,
  vaultMeta,
  envelopes,
  decryptedRecords,
  unlockError,
  onUnlockWithPassphrase,
  onLockVault,
  onSetPersistentPassphrase,
  onExportEncrypted,
  onClearVault,
  userEmail,
  onSignIn,
  onSignOut,
}) => {
  const [unlockInput, setUnlockInput] = useState("");
  const [newPassphrase, setNewPassphrase] = useState("");
  const [passphraseSuccess, setPassphraseSuccess] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [regimeFilter, setRegimeFilter] = useState<
    "all" | "strictly_convex" | "non_convex"
  >("all");
  const [cipherViewIds, setCipherViewIds] = useState<Record<string, boolean>>(
    {}
  );

  const toggleCipherView = (id: string) => {
    setCipherViewIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (isLocked) {
    return (
      <div className="max-w-lg mx-auto py-12">
        <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-slate-100">
                {t.vaultLocked}
              </h1>
              <p className="text-xs text-slate-400 font-mono tabular-nums">
                {envelopes.length} AES-256-GCM records
                {vaultMeta ? ` · Key ID ${vaultMeta.fingerprint}` : ""}
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-300">{t.enterPassphrasePrompt}</p>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!unlockInput.trim()) return;
              await onUnlockWithPassphrase(unlockInput);
              setUnlockInput("");
            }}
            className="space-y-3"
          >
            <input
              type="password"
              value={unlockInput}
              onChange={(e) => setUnlockInput(e.target.value)}
              placeholder={t.passphrasePlaceholder}
              className="w-full h-11 px-3.5 bg-[#0B0F17] border border-slate-800 rounded-lg text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
            {unlockError && (
              <div className="flex items-center gap-2 text-xs text-red-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{unlockError}</span>
              </div>
            )}
            <button
              type="submit"
              className="w-full h-11 px-4 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Unlock className="w-4 h-4" />
              <span>{t.unlockButton}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const envelopeMap = new Map(envelopes.map((env) => [env.id, env]));
  const filtered = decryptedRecords.filter((rec) => {
    const matchesRegime =
      regimeFilter === "all" || rec.regime === regimeFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      rec.prompt.toLowerCase().includes(q) ||
      rec.responseText.toLowerCase().includes(q) ||
      rec.provenanceSha256.toLowerCase().includes(q);
    return matchesRegime && matchesQuery;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
            {t.vaultTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-400 max-w-2xl">
            {t.vaultSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportEncrypted}
            disabled={envelopes.length === 0}
            className="h-10 px-4 bg-[#111827] hover:bg-slate-800 disabled:opacity-40 border border-slate-800 text-slate-200 text-xs font-medium rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.exportVault}</span>
          </button>

          <button
            type="button"
            onClick={onClearVault}
            disabled={envelopes.length === 0}
            className="h-10 px-4 bg-[#111827] hover:bg-red-950/50 disabled:opacity-40 border border-slate-800 hover:border-red-800/60 text-slate-300 hover:text-red-300 text-xs font-medium rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.clearVault}</span>
          </button>

          {vaultMeta?.mode === "passphrase" && (
            <button
              type="button"
              onClick={onLockVault}
              className="h-10 px-4 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{t.lockVault}</span>
            </button>
          )}
        </div>
      </div>

      {/* Encrypted Cloud Account Sync */}
      <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
            <Cloud className="w-4 h-4 text-indigo-400" />
            <span>{userEmail ? t.cloudSyncActive : t.localSessionOnly}</span>
          </div>
          <div className="text-xs text-slate-400 font-mono">
            {userEmail
              ? `${userEmail} · AES-256-GCM`
              : "Sign in to sync encrypted envelopes across devices."}
          </div>
        </div>

        {userEmail ? (
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="h-10 px-4 bg-[#0B0F17] hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-medium rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.signOut}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="h-10 px-4 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{t.signInGoogle}</span>
          </button>
        )}
      </div>

      {/* Persistent Passphrase Re-Key Bar */}
      <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
            <KeyRound className="w-4 h-4 text-indigo-400" />
            <span>{t.setPassphraseTitle}</span>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-400">
            Mode: {vaultMeta?.mode === "passphrase" ? "PBKDF2-SHA256 (310,000)" : "Ephemeral In-Memory Session"} · Fingerprint: {vaultMeta?.fingerprint ?? "—"}
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (newPassphrase.trim().length < 8) return;
            await onSetPersistentPassphrase(newPassphrase.trim());
            setNewPassphrase("");
            setPassphraseSuccess(true);
            setTimeout(() => setPassphraseSuccess(false), 3000);
          }}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2.5"
        >
          <input
            type="password"
            minLength={8}
            value={newPassphrase}
            onChange={(e) => setNewPassphrase(e.target.value)}
            placeholder={t.passphrasePlaceholder}
            className="h-10 w-full sm:w-64 px-3 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={newPassphrase.trim().length < 8}
            className="h-10 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.applyPassphrase}
          </button>
          {passphraseSuccess && (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
        </form>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchVaultPlaceholder}
            className="w-full h-10 pl-10 pr-3.5 bg-[#111827] border border-slate-800 rounded-lg text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-lg self-start">
          {(
            [
              { id: "all", label: t.filterAll },
              { id: "strictly_convex", label: t.filterConvex },
              { id: "non_convex", label: t.filterNonConvex },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRegimeFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                regimeFilter === tab.id
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State vs Record List */}
      {filtered.length === 0 ? (
        <div className="bg-[#111827] border border-slate-800/80 rounded-xl py-14 px-6 text-center space-y-2">
          <p className="text-sm font-medium text-slate-200">
            {t.vaultEmptyTitle}
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {t.vaultEmptyHint}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((rec) => {
            const env = envelopeMap.get(rec.id);
            const showCipher = Boolean(cipherViewIds[rec.id]);
            const isConvex = rec.regime === "strictly_convex";

            return (
              <div
                key={rec.id}
                className="bg-[#111827] border border-slate-800/80 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/70">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                    <span
                      className={
                        isConvex ? "text-emerald-400" : "text-amber-400"
                      }
                    >
                      {isConvex ? t.regimeStrictlyConvex : t.regimeNonConvex}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>λ_min={rec.minEigenvalue.toFixed(4)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{rec.modelUsed}</span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(rec.timestamp).toLocaleString()}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleCipherView(rec.id)}
                    className="h-8 px-3 bg-[#0B0F17] hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {showCipher ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>{t.hideCiphertext}</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>{t.inspectCiphertext}</span>
                      </>
                    )}
                  </button>
                </div>

                {showCipher && env ? (
                  <div className="space-y-2 text-xs font-mono bg-[#0B0F17] border border-slate-800 rounded-lg p-4 overflow-x-auto">
                    <div className="text-slate-400">
                      {t.rawEnvelope} · {env.algorithm}
                    </div>
                    <div className="text-indigo-300 break-all">
                      IV (96-bit): {env.ivBase64}
                    </div>
                    <div className="text-slate-300 break-all">
                      Ciphertext: {env.ciphertextBase64}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="text-sm font-medium text-slate-100">
                      {rec.prompt}
                    </div>
                    <div className="text-xs leading-relaxed text-slate-300 whitespace-pre-wrap">
                      {rec.responseText}
                    </div>
                    <div className="pt-2 text-[11px] font-mono text-slate-500 break-all">
                      SHA-256: {rec.provenanceSha256}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
