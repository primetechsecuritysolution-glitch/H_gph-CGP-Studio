import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Sliders,
  Lock,
  Unlock,
  Shield,
  Moon,
  Menu,
  X,
  Globe,
  LogIn,
  LogOut,
  ScanSearch,
} from "lucide-react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { auth, googleAuthProvider } from "./lib/firebase";
import {
  clearCloudRecords,
  fetchCloudRecords,
  loadCloudVaultConfig,
  rekeyCloudVault,
  saveCloudRecord,
  saveCloudVaultConfig,
} from "./lib/cloudVault";
import {
  MATRIX_PRESETS,
  resizeSystemDimension,
  runCGPSolverPipeline,
  type ParsedProtocolConfig,
} from "./lib/cgpEngine";
import {
  decryptPayload,
  derivePassphraseKey,
  encryptPayload,
  generateEphemeralSessionKey,
  type EncryptedEnvelope,
  type VaultMetadata,
} from "./lib/e2ee";
import {
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
  type LanguageCode,
} from "./i18n/translations";
import {
  WorkbenchView,
  type ExecutionOutput,
  type RouteMode,
} from "./components/WorkbenchView";
import type { CitationLogEntry } from "./components/CitationLogSidebar";
import { SpectralView } from "./components/SpectralView";
import { VaultView, type DecryptedVaultRecord } from "./components/VaultView";
import { SecurityView } from "./components/SecurityView";
import { SearchMatchView } from "./components/SearchMatchView";

type ActiveTab = "workbench" | "spectral" | "searchMatch" | "vault" | "security";

const VAULT_META_KEY = "hgph_cgp_vault_meta_v1";
const VAULT_DATA_KEY = "hgph_cgp_vault_envelopes_v1";

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("workbench");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Multi-language & late-night comfort state
  const [lang, setLang] = useState<LanguageCode>("en");
  const [nightComfort, setNightComfort] = useState(false);

  // CGP Matrix & ODE Parameters
  const initialPreset = MATRIX_PRESETS[0];
  const [dimension, setDimension] = useState<number>(initialPreset.dimension);
  const [theta0, setTheta0] = useState<number[]>(initialPreset.theta0);
  const [W, setW] = useState<number[][]>(initialPreset.W);
  const [H, setH] = useState<number[][]>(initialPreset.H);
  const [bias, setBias] = useState<number[]>(initialPreset.bias);
  const [epsilon, setEpsilon] = useState<number>(1e-6);

  // Execution & Gemini Routing State
  const [prompt, setPrompt] = useState<string>(
    "Evaluate global optimization stability and recent advances in curvature-aware generative routing."
  );
  const [routeMode, setRouteMode] = useState<RouteMode>("live_grounded");
  const [isExecuting, setIsExecuting] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [executionError, setExecutionError] = useState<string | null>(null);
  const [lastOutput, setLastOutput] = useState<ExecutionOutput | null>(null);

  // End-to-End Encryption Vault State
  const [activeKey, setActiveKey] = useState<CryptoKey | null>(null);
  const [vaultMeta, setVaultMeta] = useState<VaultMetadata | null>(null);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [envelopes, setEnvelopes] = useState<EncryptedEnvelope[]>([]);
  const [decryptedRecords, setDecryptedRecords] = useState<
    DecryptedVaultRecord[]
  >([]);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [vaultInitialized, setVaultInitialized] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [sessionCitations, setSessionCitations] = useState<CitationLogEntry[]>(
    []
  );

  const t = TRANSLATIONS[lang];
  const currentLangObj =
    SUPPORTED_LANGUAGES.find((l) => l.code === lang) ?? SUPPORTED_LANGUAGES[0];

  // Sync document direction (LTR/RTL), lang attribute, and night-comfort class
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = currentLangObj.dir;
  }, [lang, currentLangObj.dir]);

  useEffect(() => {
    if (nightComfort) {
      document.documentElement.classList.add("night-comfort");
    } else {
      document.documentElement.classList.remove("night-comfort");
    }
  }, [nightComfort]);

  // Initialize E2EE Vault Key on load
  useEffect(() => {
    let cancelled = false;
    async function initVault() {
      try {
        const storedMetaRaw = localStorage.getItem(VAULT_META_KEY);
        const storedEnvelopesRaw = localStorage.getItem(VAULT_DATA_KEY);
        const parsedEnvelopes: EncryptedEnvelope[] = storedEnvelopesRaw
          ? (JSON.parse(storedEnvelopesRaw) as EncryptedEnvelope[])
          : [];

        if (!cancelled) {
          setEnvelopes(parsedEnvelopes);
        }

        if (storedMetaRaw) {
          const parsedMeta = JSON.parse(storedMetaRaw) as VaultMetadata;
          if (parsedMeta.mode === "passphrase") {
            if (!cancelled) {
              setVaultMeta(parsedMeta);
              setIsLocked(true);
              setVaultInitialized(true);
            }
            return;
          }
        }

        const { key, metadata } = await generateEphemeralSessionKey();
        if (!cancelled) {
          setActiveKey(key);
          setVaultMeta(metadata);
          setIsLocked(false);
          setVaultInitialized(true);
        }
      } catch {
        const { key, metadata } = await generateEphemeralSessionKey();
        if (!cancelled) {
          setActiveKey(key);
          setVaultMeta(metadata);
          setIsLocked(false);
          setVaultInitialized(true);
        }
      }
    }
    initVault();
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen to Firebase Auth state and sync encrypted cloud records
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !vaultInitialized || !authUser || !authUser.emailVerified) {
      return;
    }
    let cancelled = false;

    async function syncFromCloud(uid: string) {
      try {
        const [cloudMeta, cloudEnvelopes] = await Promise.all([
          loadCloudVaultConfig(uid),
          fetchCloudRecords(uid, 50),
        ]);
        if (cancelled) return;

        if (cloudMeta && cloudMeta.mode === "passphrase") {
          setVaultMeta(cloudMeta);
          localStorage.setItem(VAULT_META_KEY, JSON.stringify(cloudMeta));
          if (cloudEnvelopes.length > 0) {
            setEnvelopes(cloudEnvelopes);
            localStorage.setItem(VAULT_DATA_KEY, JSON.stringify(cloudEnvelopes));
          }

          if (activeKey && vaultMeta?.fingerprint === cloudMeta.fingerprint) {
            const decrypted: DecryptedVaultRecord[] = [];
            for (const env of cloudEnvelopes) {
              try {
                decrypted.push(
                  await decryptPayload<DecryptedVaultRecord>(activeKey, env)
                );
              } catch {
                // Skip mismatched envelope
              }
            }
            if (!cancelled) {
              setDecryptedRecords(decrypted);
              setIsLocked(false);
            }
          } else {
            setActiveKey(null);
            setDecryptedRecords([]);
            setIsLocked(true);
          }
          return;
        }

        if (cloudEnvelopes.length > 0) {
          setEnvelopes(cloudEnvelopes);
          if (activeKey) {
            const decrypted: DecryptedVaultRecord[] = [];
            for (const env of cloudEnvelopes) {
              try {
                decrypted.push(
                  await decryptPayload<DecryptedVaultRecord>(activeKey, env)
                );
              } catch {
                // Skip ephemeral envelope from another device
              }
            }
            if (!cancelled && decrypted.length > 0) {
              setDecryptedRecords(decrypted);
            }
          }
        }
      } catch (err) {
        console.error("Cloud sync failed:", err);
      }
    }

    void syncFromCloud(authUser.uid);
    return () => {
      cancelled = true;
    };
  }, [authReady, vaultInitialized, authUser]);

  // Compute live H_gph(θ) spectral decomposition and RK4 ODE trajectory
  const solveResult = useMemo(() => {
    return runCGPSolverPipeline(theta0, W, H, bias, epsilon);
  }, [theta0, W, H, bias, epsilon]);

  const handleSelectPreset = (presetId: string) => {
    const found = MATRIX_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setDimension(found.dimension);
    setTheta0(found.theta0.map((v) => v));
    setW(found.W.map((row) => [...row]));
    setH(found.H.map((row) => [...row]));
    setBias(found.bias.map((v) => v));
  };

  const handleApplyProtocolConfig = (
    config: ParsedProtocolConfig,
    switchToWorkbench = false
  ) => {
    setDimension(config.dimension);
    setTheta0([...config.theta0]);
    setW(config.W.map((row) => [...row]));
    setH(config.H.map((row) => [...row]));
    setBias([...config.bias]);
    if (switchToWorkbench) {
      setActiveTab("workbench");
    }
  };

  const handleChangeDimension = (newDim: number) => {
    if (newDim === dimension) return;
    const resized = resizeSystemDimension(newDim, theta0, W, H, bias);
    setDimension(newDim);
    setTheta0(resized.theta0);
    setW(resized.W);
    setH(resized.H);
    setBias(resized.bias);
  };

  const handleUpdateMatrix = (
    target: "H" | "W",
    row: number,
    col: number,
    value: number
  ) => {
    const updater = (prev: number[][]) =>
      prev.map((r, rIdx) =>
        rIdx === row ? r.map((c, cIdx) => (cIdx === col ? value : c)) : r
      );
    if (target === "H") setH(updater);
    else setW(updater);
  };

  const handleUpdateVector = (
    target: "theta0" | "bias",
    idx: number,
    value: number
  ) => {
    const updater = (prev: number[]) =>
      prev.map((v, i) => (i === idx ? value : v));
    if (target === "theta0") setTheta0(updater);
    else setBias(updater);
  };

  const handleExecute = async (overrideMode?: RouteMode) => {
    const effectiveMode = overrideMode ?? routeMode;
    if (overrideMode) setRouteMode(overrideMode);
    if (!prompt.trim()) return;

    setIsExecuting(true);
    setExecutionError(null);

    try {
      const res = await fetch("/api/cgp/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          routeMode: effectiveMode,
          languageName: currentLangObj.englishName,
          spectrum: solveResult.spectrum,
          equationMode: solveResult.equationMode,
          thetaTerminal: solveResult.terminalState,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const recordId =
        typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `rec_${Date.now()}`;
      const timestamp = new Date().toISOString();

      const output: ExecutionOutput = {
        id: recordId,
        text: data.text ?? "",
        routeTaken: data.routeTaken ?? "live",
        modelUsed: data.modelUsed ?? "gemini-4-hydrogen",
        sources: Array.isArray(data.sources) ? data.sources : [],
        provenanceSha256: data.provenanceSha256 ?? "",
        timestamp,
      };
      setLastOutput(output);

      const newCitationEntry: CitationLogEntry = {
        id: recordId,
        prompt: prompt.trim(),
        modelUsed: output.modelUsed,
        routeTaken: output.routeTaken,
        sources: output.sources,
        searchQueries: Array.isArray(data.searchQueries)
          ? data.searchQueries
          : [],
        provenanceSha256: output.provenanceSha256,
        timestamp,
      };
      setSessionCitations((prev) => [newCitationEntry, ...prev].slice(0, 50));

      // Encrypt & persist record to E2EE vault if unlocked
      if (activeKey && !isLocked) {
        const recordToEncrypt: DecryptedVaultRecord = {
          id: recordId,
          prompt: prompt.trim(),
          responseText: output.text,
          regime: solveResult.spectrum.regime,
          equationMode: solveResult.equationMode,
          modelUsed: output.modelUsed,
          routeTaken: output.routeTaken,
          minEigenvalue: solveResult.spectrum.minEigenvalue,
          terminalState: solveResult.terminalState,
          provenanceSha256: output.provenanceSha256,
          sources: output.sources,
          searchQueries: newCitationEntry.searchQueries,
          timestamp,
        };

        const envelope = await encryptPayload(
          activeKey,
          recordToEncrypt,
          recordId,
          solveResult.spectrum.regime
        );

        setEnvelopes((prev) => {
          const nextEnvelopes = [envelope, ...prev].slice(0, 50);
          localStorage.setItem(VAULT_DATA_KEY, JSON.stringify(nextEnvelopes));
          return nextEnvelopes;
        });
        setDecryptedRecords((prev) => [recordToEncrypt, ...prev].slice(0, 50));

        if (authUser && authUser.emailVerified) {
          if (vaultMeta) {
            void saveCloudVaultConfig(authUser.uid, vaultMeta);
          }
          void saveCloudRecord(
            authUser.uid,
            envelope,
            solveResult.equationMode,
            output.provenanceSha256
          );
        }
      }
    } catch (err) {
      setExecutionError(
        err instanceof Error ? err.message : "Protocol execution failed."
      );
    } finally {
      setIsExecuting(false);
    }
  };

  const handleTranslateOutput = async () => {
    if (!lastOutput) return;
    setIsTranslating(true);
    try {
      const res = await fetch("/api/cgp/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: lastOutput.text,
          targetLanguageName: currentLangObj.englishName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Translation failed.");
      }
      setLastOutput((prev) =>
        prev ? { ...prev, translatedText: data.translatedText } : prev
      );
    } catch (err) {
      setExecutionError(
        err instanceof Error ? err.message : "Translation failed."
      );
    } finally {
      setIsTranslating(false);
    }
  };

  const handleUnlockWithPassphrase = async (passphrase: string) => {
    setUnlockError(null);
    if (!vaultMeta?.saltBase64 || !vaultMeta?.verifierHash) {
      setUnlockError(t.wrongPassphraseError);
      return;
    }

    const derived = await derivePassphraseKey(passphrase, vaultMeta.saltBase64);
    if (derived.verifierHash !== vaultMeta.verifierHash) {
      setUnlockError(t.wrongPassphraseError);
      return;
    }

    const decrypted: DecryptedVaultRecord[] = [];
    for (const env of envelopes) {
      try {
        const rec = await decryptPayload<DecryptedVaultRecord>(
          derived.key,
          env
        );
        decrypted.push(rec);
      } catch {
        // Skip corrupted or mismatched envelope
      }
    }

    setActiveKey(derived.key);
    setDecryptedRecords(decrypted);
    setIsLocked(false);
  };

  const handleLockVault = () => {
    setActiveKey(null);
    setDecryptedRecords([]);
    setIsLocked(true);
  };

  const handleSetPersistentPassphrase = async (passphrase: string) => {
    const derived = await derivePassphraseKey(passphrase);
    const nextEnvelopes: EncryptedEnvelope[] = [];
    const cloudPayloads: Array<{
      envelope: EncryptedEnvelope;
      equationMode: string;
      provenanceSha256: string;
    }> = [];

    for (const rec of decryptedRecords) {
      const env = await encryptPayload(
        derived.key,
        rec,
        rec.id,
        rec.regime
      );
      nextEnvelopes.push(env);
      cloudPayloads.push({
        envelope: env,
        equationMode: rec.equationMode,
        provenanceSha256: rec.provenanceSha256,
      });
    }

    const nextMeta: VaultMetadata = {
      mode: "passphrase",
      saltBase64: derived.saltBase64,
      verifierHash: derived.verifierHash,
      fingerprint: derived.fingerprint,
      iterations: 310_000,
    };

    localStorage.setItem(VAULT_META_KEY, JSON.stringify(nextMeta));
    localStorage.setItem(VAULT_DATA_KEY, JSON.stringify(nextEnvelopes));

    setActiveKey(derived.key);
    setVaultMeta(nextMeta);
    setEnvelopes(nextEnvelopes);
    setIsLocked(false);

    if (authUser && authUser.emailVerified) {
      await rekeyCloudVault(authUser.uid, nextMeta, cloudPayloads);
    }
  };

  const handleExportEncrypted = () => {
    const bundle = {
      protocol: "H_gph(θ)::UNIFIED-ALL-IN-ONE-CGP",
      algorithm: "AES-256-GCM",
      metadata: vaultMeta,
      envelopes,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hgph-cgp-e2ee-vault-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClearVault = () => {
    const idsToDelete = envelopes.map((e) => e.id);
    setEnvelopes([]);
    setDecryptedRecords([]);
    localStorage.removeItem(VAULT_DATA_KEY);
    if (authUser && authUser.emailVerified && idsToDelete.length > 0) {
      void clearCloudRecords(authUser.uid, idsToDelete);
    }
  };

  const handleSignIn = async () => {
    setExecutionError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setExecutionError(
        err instanceof Error ? err.message : "Google Sign-In failed."
      );
    }
  };

  const handleSignOut = async () => {
    await firebaseSignOut(auth);
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: "workbench", label: t.navWorkbench, icon: Activity },
    { id: "spectral", label: t.navSpectral, icon: Sliders },
    { id: "searchMatch", label: t.navSearchMatch, icon: ScanSearch },
    { id: "vault", label: t.navVault, icon: Lock },
    { id: "security", label: t.navSecurity, icon: Shield },
  ];

  const activeNavLabel =
    navItems.find((item) => item.id === activeTab)?.label ?? t.navWorkbench;

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed lg:sticky top-0 inset-y-0 start-0 z-40 w-64 h-screen bg-[#0F1521] border-e border-slate-800/80 flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen
            ? "translate-x-0"
            : "-translate-x-full rtl:translate-x-full lg:translate-x-0 lg:rtl:translate-x-0"
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-800/80 flex items-center justify-between">
            <span className="font-display text-base font-semibold tracking-tight text-slate-50 whitespace-nowrap shrink-0">
              {t.brandTitle}
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-2 text-slate-400 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full h-10 px-3.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-indigo-600/15 text-indigo-200 border border-indigo-500/40"
                      : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Ergonomic Late-Night Controls, Account & Quiet Attribution */}
        <div className="p-4 border-t border-slate-800/80 space-y-2.5">
          {authUser ? (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full h-10 px-3.5 rounded-lg border border-slate-800 bg-[#0B0F17] text-xs font-medium text-slate-300 hover:text-white flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="truncate">{authUser.email ?? t.signOut}</span>
              <LogOut className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSignIn()}
              className="w-full h-10 px-3.5 rounded-lg border border-indigo-500/40 bg-indigo-600/15 text-xs font-medium text-indigo-200 hover:bg-indigo-600/25 flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="truncate">{t.signInGoogle}</span>
              <LogIn className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setNightComfort((v) => !v)}
            aria-pressed={nightComfort}
            className={`w-full h-10 px-3.5 rounded-lg border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
              nightComfort
                ? "bg-amber-500/10 border-amber-500/40 text-amber-200"
                : "bg-[#0B0F17] border-slate-800 text-slate-400 hover:text-slate-200"
            }`}
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Moon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.nightComfortLabel}</span>
            </span>
            <span className="font-mono text-[11px] shrink-0">
              {nightComfort ? "ON" : "OFF"}
            </span>
          </button>

          <div className="text-[11px] text-slate-500 leading-relaxed pt-1">
            © 2026 Gazi Pollob Hussain
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb — Language Switcher — Primary Vault/Run Action */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 bg-[#0B0F17]/95 backdrop-blur-sm border-b border-slate-800/80 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden h-10 w-10 flex items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:text-white shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm text-slate-400 truncate">
              <span className="hidden sm:inline">{t.brandTitle} / </span>
              <span className="text-slate-100 font-medium">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-slate-400 hidden sm:block shrink-0" />
              <select
                aria-label={t.languageLabel}
                value={lang}
                onChange={(e) => setLang(e.target.value as LanguageCode)}
                className="h-10 px-3 bg-[#111827] border border-slate-800 rounded-lg text-xs font-medium text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeName}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                if (isLocked) {
                  setActiveTab("vault");
                } else if (vaultMeta?.mode === "passphrase") {
                  handleLockVault();
                } else {
                  setActiveTab("vault");
                }
              }}
              className="h-10 px-4 bg-[#111827] hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isLocked ? (
                <>
                  <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>{t.vaultLocked}</span>
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{t.vaultUnlocked}</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === "workbench" && (
            <WorkbenchView
              t={t}
              dimension={dimension}
              theta0={theta0}
              W={W}
              H={H}
              bias={bias}
              prompt={prompt}
              routeMode={routeMode}
              solveResult={solveResult}
              isExecuting={isExecuting}
              isTranslating={isTranslating}
              executionError={executionError}
              lastOutput={lastOutput}
              citationLog={[
                ...sessionCitations,
                ...decryptedRecords
                  .filter(
                    (rec) => !sessionCitations.some((sc) => sc.id === rec.id)
                  )
                  .map((rec) => ({
                    id: rec.id,
                    prompt: rec.prompt,
                    modelUsed: rec.modelUsed,
                    routeTaken: rec.routeTaken,
                    sources: rec.sources,
                    searchQueries: rec.searchQueries,
                    provenanceSha256: rec.provenanceSha256,
                    timestamp: rec.timestamp,
                  })),
              ]}
              onSelectPreset={handleSelectPreset}
              onChangeDimension={handleChangeDimension}
              onUpdateMatrix={handleUpdateMatrix}
              onUpdateVector={handleUpdateVector}
              onChangePrompt={setPrompt}
              onChangeRouteMode={setRouteMode}
              onExecute={handleExecute}
              onTranslateOutput={handleTranslateOutput}
              onApplyProtocolConfig={(cfg) => handleApplyProtocolConfig(cfg, false)}
            />
          )}

          {activeTab === "spectral" && (
            <SpectralView
              t={t}
              epsilon={epsilon}
              onChangeEpsilon={setEpsilon}
              solveResult={solveResult}
            />
          )}

          {activeTab === "searchMatch" && (
            <SearchMatchView
              t={t}
              activeConfig={{ dimension, theta0, bias, W, H }}
              activeSolveResult={solveResult}
              decryptedRecords={decryptedRecords}
              isVaultLocked={isLocked}
              onApplyProtocolConfig={(cfg) => handleApplyProtocolConfig(cfg, true)}
            />
          )}

          {activeTab === "vault" && (
            <VaultView
              t={t}
              isLocked={isLocked}
              vaultMeta={vaultMeta}
              envelopes={envelopes}
              decryptedRecords={decryptedRecords}
              unlockError={unlockError}
              onUnlockWithPassphrase={handleUnlockWithPassphrase}
              onLockVault={handleLockVault}
              onSetPersistentPassphrase={handleSetPersistentPassphrase}
              onExportEncrypted={handleExportEncrypted}
              onClearVault={handleClearVault}
              userEmail={authUser?.email ?? null}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
            />
          )}

          {activeTab === "security" && (
            <SecurityView
              t={t}
              activeKey={activeKey}
              vaultMeta={vaultMeta}
              isLocked={isLocked}
            />
          )}
        </main>
      </div>
    </div>
  );
}
