import React, { useState } from "react";
import { ShieldCheck, Lock, Mail, Phone, CheckCircle2, AlertTriangle } from "lucide-react";
import {
  encryptPayload,
  decryptPayload,
  type EncryptedEnvelope,
  type VaultMetadata,
} from "../lib/e2ee";
import type { TranslationStrings } from "../i18n/translations";

interface SecurityViewProps {
  t: TranslationStrings;
  activeKey: CryptoKey | null;
  vaultMeta: VaultMetadata | null;
  isLocked: boolean;
}

export const SecurityView: React.FC<SecurityViewProps> = ({
  t,
  activeKey,
  vaultMeta,
  isLocked,
}) => {
  const [sampleText, setSampleText] = useState(
    "Confidential Hessian parameter θ=[0.65, -0.35, 0.20] · H_gph(θ)"
  );
  const [envelope, setEnvelope] = useState<EncryptedEnvelope | null>(null);
  const [decryptedResult, setDecryptedResult] = useState<string | null>(null);
  const [labError, setLabError] = useState<string | null>(null);

  const handleEncrypt = async () => {
    setLabError(null);
    setDecryptedResult(null);
    if (!activeKey || isLocked) {
      setLabError(t.vaultLocked);
      return;
    }
    try {
      const env = await encryptPayload(
        activeKey,
        { text: sampleText, verifiedAt: new Date().toISOString() },
        "lab-probe",
        "custom"
      );
      setEnvelope(env);
    } catch (err) {
      setLabError(err instanceof Error ? err.message : "Encryption failed");
    }
  };

  const handleDecrypt = async () => {
    setLabError(null);
    if (!activeKey || !envelope || isLocked) {
      setLabError(t.vaultLocked);
      return;
    }
    try {
      const data = await decryptPayload<{ text: string; verifiedAt: string }>(
        activeKey,
        envelope
      );
      setDecryptedResult(data.text);
    } catch (err) {
      setLabError(err instanceof Error ? err.message : "GCM integrity check failed");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
          {t.securityTitle}
        </h1>
        <p className="mt-1 text-sm text-slate-400 max-w-2xl">
          {t.securitySubtitle}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Live AES-256-GCM Cipher Lab (7 cols) */}
        <div className="lg:col-span-7 bg-[#111827] border border-slate-800/80 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                {t.cipherLabTitle}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {t.cipherLabSubtitle}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-emerald-400 inline-flex items-center gap-1.5 shrink-0">
              <ShieldCheck className="w-4 h-4" />
              <span>AES-256-GCM</span>
            </span>
          </div>

          <div>
            <label
              htmlFor="cipher-lab-input"
              className="block text-xs font-medium text-slate-300 mb-2"
            >
              {t.plaintextInputLabel}
            </label>
            <textarea
              id="cipher-lab-input"
              rows={3}
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              className="w-full p-3 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs font-mono text-slate-100 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleEncrypt}
              disabled={!activeKey || isLocked}
              className="h-10 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-medium rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{t.encryptTestButton}</span>
            </button>

            <button
              type="button"
              onClick={handleDecrypt}
              disabled={!envelope || !activeKey || isLocked}
              className="h-10 px-4 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 text-xs font-medium rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{t.decryptTestButton}</span>
            </button>
          </div>

          {labError && (
            <div className="flex items-center gap-2 text-xs text-red-400">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{labError}</span>
            </div>
          )}

          {envelope && (
            <div className="p-4 bg-[#0B0F17] border border-slate-800 rounded-lg space-y-2 text-xs font-mono">
              <div className="text-slate-400">
                Key Fingerprint: {vaultMeta?.fingerprint ?? "—"} · IV:{" "}
                <span className="text-indigo-300">{envelope.ivBase64}</span>
              </div>
              <div className="text-slate-300 break-all">
                {envelope.ciphertextBase64}
              </div>
            </div>
          )}

          {decryptedResult !== null && (
            <div className="p-3.5 bg-emerald-950/30 border border-emerald-800/50 rounded-lg text-xs text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span className="font-mono break-all">{decryptedResult}</span>
            </div>
          )}
        </div>

        {/* Author Attribution & Protocol Governance (5 cols) */}
        <div className="lg:col-span-5 bg-[#111827] border border-slate-800/80 rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              {t.authorAttributionTitle}
            </h2>
            <p className="mt-1 text-xs font-mono text-slate-400">
              H_gph(θ)::UNIFIED-ALL-IN-ONE-CGP
            </p>
          </div>

          <div className="space-y-4 pt-3 border-t border-slate-800/80 text-xs">
            <div>
              <div className="text-slate-500 mb-1">{t.ipHolderLabel}</div>
              <div className="text-sm font-semibold text-slate-100">
                Gazi Pollob Hussain
              </div>
            </div>

            <div>
              <div className="text-slate-500 mb-1.5">{t.contactEmailsLabel}</div>
              <ul className="space-y-1.5 font-mono text-slate-300">
                {[
                  "aikovenv@gmail.com",
                  "ownitbyme@gmail.com",
                  "getsetgo2me@gmail.com",
                ].map((email) => (
                  <li key={email} className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <a
                      href={`mailto:${email}`}
                      className="hover:text-indigo-300 transition-colors"
                    >
                      {email}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <div className="text-slate-500 mb-1.5">{t.contactPhonesLabel}</div>
              <ul className="space-y-1.5 font-mono tabular-nums text-slate-300">
                {["+8801974309970", "+8801751505904"].map((phone) => (
                  <li key={phone} className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>{phone}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800/80 text-xs text-slate-500 leading-relaxed">
            Zero plaintext vault storage: PBKDF2 keys are derived exclusively in browser memory and never transmitted to server endpoints.
          </div>
        </div>
      </div>
    </div>
  );
};
