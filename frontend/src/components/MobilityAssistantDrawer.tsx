import React, { useState } from 'react';
import {
  Bot,
  Download,
  Send,
  Sparkles,
  X,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { api } from '../services/api';
import { DataOriginBadge, DataOriginType } from './ui/DataOriginBadge';

interface MobilityAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  'Quels sont les axes les plus congestionnés actuellement ?',
  'Quelles communes connaissent le plus de problèmes de circulation ?',
  'Quelles sont les heures les plus difficiles pour circuler ?',
  'Quels incidents nécessitent une intervention ?',
  'Quels sont les itinéraires alternatifs recommandés ?',
  'Expliquer les tendances et facteurs SHAP du modèle IA',
  'Quelles zones nécessitent un renforcement des transports publics ?'
];

export const MobilityAssistantDrawer: React.FC<MobilityAssistantDrawerProps> = ({ isOpen, onClose }) => {
  const [question, setQuestion] = useState(QUICK_PROMPTS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  if (!isOpen) return null;

  const askAssistant = async (qText?: string) => {
    const q = (qText ?? question).trim();
    if (!q) return;
    setQuestion(q);
    setLoading(true);
    setError(null);
    try {
      const data = await api.queryMobilityAssistant(q);
      setResult(data);
    } catch (e: any) {
      setError(e?.message || "Erreur lors de l'analyse");
    } finally {
      setLoading(false);
    }
  };

  const exportMarkdown = () => {
    if (!result) return;
    const md = [
      `# Rapport Assistant Mobilité SmartTraffic AI`,
      `**Question :** ${result.question}`,
      `**Origine des données :** ${result.data_origin}`,
      `**Généré le :** ${result.generated_at}`,
      ``,
      result.answer_markdown,
      ``,
      `## Recommandations`,
      ...(result.recommendations || []).map((r: string) => `- ${r}`),
      ``,
      `> Limites : ${result.limitations}`
    ].join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rapport_assistant_mobilite_${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-[1700] flex justify-end bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-full flex flex-col border-l border-slate-200 dark:border-white/15 bg-white/95 dark:bg-[#070d1c]/95 backdrop-blur-xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 text-white shadow">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Assistant IA de Mobilité
                </h2>
                <DataOriginBadge origin={(result?.data_origin as DataOriginType) || 'REAL'} compact />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Basé exclusivement sur les données & modèles réels de Casablanca
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l'assistant"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* Quick Questions */}
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-cyan-500" />
              <span>Questions Opérationnelles Rapides</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => askAssistant(qp)}
                  className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 hover:border-sky-400 dark:hover:border-cyan-400 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 text-left transition-all"
                >
                  {qp}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 flex items-center gap-2 text-rose-700 dark:text-rose-200 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading && (
            <div className="space-y-3 py-4">
              <div className="h-16 rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
              <div className="h-40 rounded-xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse" />
            </div>
          )}

          {!loading && result && (
            <div className="space-y-4">
              {/* Highlights */}
              {result.highlights?.length > 0 && (
                <div className="grid grid-cols-3 gap-2 text-center">
                  {result.highlights.map((h: any) => (
                    <div
                      key={h.label}
                      className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/90 dark:bg-white/5 p-2.5"
                    >
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{h.label}</div>
                      <div className="text-sm font-black font-mono text-slate-900 dark:text-white truncate">{h.value}</div>
                      <div className="text-[10px] text-cyan-600 dark:text-cyan-400 truncate">{h.unit}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Structured Text Analysis */}
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/70 p-3.5 space-y-1.5 leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-line">
                {result.answer_markdown}
              </div>

              {/* Embedded Recharts Bar Visualization */}
              {result.chart_data?.length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/70 p-3">
                  <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 mb-2">
                    {result.chart_title}
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={result.chart_data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} width={34} />
                        <Tooltip />
                        <Bar dataKey="value" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Recommendations */}
              {result.recommendations?.length > 0 && (
                <div className="rounded-2xl border border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-950/25 p-3 space-y-1.5">
                  <div className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                    Recommandations Opérationnelles
                  </div>
                  {result.recommendations.map((rec: string, idx: number) => (
                    <div key={idx} className="flex items-start gap-1.5 text-[11px] text-slate-700 dark:text-slate-200">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Honest Data Limits + Export */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-50/60 dark:bg-amber-950/20 p-2.5 text-[10px] text-amber-800 dark:text-amber-200">
                <span>
                  <strong>Limites :</strong> {result.limitations}
                </span>
                <button
                  type="button"
                  onClick={exportMarkdown}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-cyan-500 text-white dark:text-slate-950 px-2.5 py-1.5 font-bold shrink-0"
                >
                  <Download className="h-3 w-3" />
                  <span>Rapport .md</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Query Input Footer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            askAssistant();
          }}
          className="p-3 border-t border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-900/60 flex items-center gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Posez une question mobilité sur Casablanca..."
            className="flex-1 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white px-3.5 py-2 text-xs font-bold shadow"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Analyser</span>
          </button>
        </form>
      </div>
    </div>
  );
};
