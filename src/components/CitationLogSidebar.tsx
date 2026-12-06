import React, { useState } from "react";
import { BookOpen, ExternalLink, Search } from "lucide-react";
import type { TranslationStrings } from "../i18n/translations";

export interface CitationLogEntry {
  id: string;
  prompt: string;
  modelUsed: string;
  routeTaken: string;
  sources: Array<{ title: string; uri: string }>;
  searchQueries?: string[];
  provenanceSha256: string;
  timestamp: string;
}

interface CitationLogSidebarProps {
  t: TranslationStrings;
  entries: CitationLogEntry[];
  activeExecutionId?: string;
}

export const CitationLogSidebar: React.FC<CitationLogSidebarProps> = ({
  t,
  entries,
  activeExecutionId,
}) => {
  const [citedOnly, setCitedOnly] = useState(false);

  const visibleEntries = citedOnly
    ? entries.filter((entry) => entry.sources.length > 0)
    : entries;

  return (
    <aside
      aria-label={t.citationLogTitle}
      className="bg-[#111827] border border-slate-800/80 rounded-xl flex flex-col max-h-[840px]"
    >
      <div className="p-4 border-b border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-indigo-400 shrink-0" />
            <h2 className="text-sm font-semibold text-slate-100 truncate">
              {t.citationLogTitle}
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
            {entries.length}
          </span>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          {t.citationLogSubtitle}
        </p>

        <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setCitedOnly(false)}
            className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              !citedOnly
                ? "bg-indigo-600 text-white"
                : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
            }`}
          >
            {t.filterAll}
          </button>
          <button
            type="button"
            onClick={() => setCitedOnly(true)}
            className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              citedOnly
                ? "bg-indigo-600 text-white"
                : "text-slate-400 hover:text-slate-100 hover:bg-slate-800"
            }`}
          >
            {t.citedOnlyFilter}
          </button>
        </div>
      </div>

      <div className="p-4 overflow-y-auto space-y-4 flex-1">
        {visibleEntries.length === 0 ? (
          <div className="py-10 text-center space-y-1.5">
            <p className="text-xs font-medium text-slate-300">
              {t.citationLogEmptyTitle}
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              {t.citationLogEmptyHint}
            </p>
          </div>
        ) : (
          visibleEntries.map((entry) => {
            const isCurrent = entry.id === activeExecutionId;
            return (
              <div
                key={entry.id}
                className={`p-3.5 rounded-lg border space-y-2.5 transition-colors ${
                  isCurrent
                    ? "bg-[#0F172A] border-indigo-500/50"
                    : "bg-[#0B0F17] border-slate-800/80"
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-400">
                  <span>{new Date(entry.timestamp).toLocaleTimeString()}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate max-w-[130px]">
                    {entry.modelUsed}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      entry.sources.length > 0
                        ? "text-emerald-400"
                        : "text-slate-500"
                    }
                  >
                    {entry.sources.length} {t.citationsCountLabel}
                  </span>
                </div>

                <p className="text-xs text-slate-200 line-clamp-2 leading-relaxed">
                  {entry.prompt}
                </p>

                {entry.searchQueries && entry.searchQueries.length > 0 && (
                  <div className="space-y-1 pt-1 border-t border-slate-800/60">
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Search className="w-3 h-3 shrink-0" />
                      <span>{t.searchQueriesUsed}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 space-y-0.5">
                      {entry.searchQueries.slice(0, 3).map((q, i) => (
                        <div key={i} className="truncate">
                          “{q}”
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {entry.sources.length > 0 ? (
                  <ul className="space-y-1.5 pt-1 border-t border-slate-800/60">
                    {entry.sources.map((src, idx) => {
                      let hostname = "";
                      let isSafeUrl = false;
                      try {
                        const parsed = new URL(src.uri);
                        isSafeUrl =
                          parsed.protocol === "https:" ||
                          parsed.protocol === "http:";
                        hostname = parsed.hostname.replace(/^www\./, "");
                      } catch {
                        hostname = "";
                      }
                      if (!isSafeUrl) return null;
                      return (
                        <li key={idx}>
                          <a
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-start justify-between gap-2 p-2 rounded-md bg-[#111827] hover:bg-slate-800/80 border border-slate-800/70 hover:border-indigo-500/50 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="text-xs text-slate-200 group-hover:text-white truncate">
                                {src.title}
                              </div>
                              {hostname && (
                                <div className="text-[11px] font-mono text-slate-500 truncate">
                                  {hostname}
                                </div>
                              )}
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-indigo-300 shrink-0 mt-0.5" />
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-800/60">
                    {t.noCitationsForRun}
                  </div>
                )}

                {entry.provenanceSha256 && (
                  <div className="text-[10px] font-mono text-slate-500 truncate">
                    SHA {entry.provenanceSha256.slice(0, 16)}…
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
