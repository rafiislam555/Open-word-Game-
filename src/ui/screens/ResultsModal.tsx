import React from 'react';
import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { MissionResultSummary } from '../../game/types';

interface ResultsModalProps {
  result: MissionResultSummary;
  onRetry: (missionId: string) => void;
  onContinue: () => void;
}

export const ResultsModal: React.FC<ResultsModalProps> = ({ result, onRetry, onContinue }) => {
  return (
    <div className="fixed inset-0 z-40 bg-zinc-950/90 flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-md p-6 text-center space-y-4">
        <div className="flex justify-center">
          {result.success ? (
            <CheckCircle2 className="w-12 h-12 text-emerald-400" />
          ) : (
            <XCircle className="w-12 h-12 text-rose-400" />
          )}
        </div>

        <div>
          <div
            className={`text-[11px] font-bold uppercase tracking-[0.2em] ${
              result.success ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {result.success ? 'Mission Complete' : 'Mission Failed'}
          </div>
          <h2 className="text-xl font-black text-zinc-100 mt-1">{result.title}</h2>
          <p className="text-xs text-zinc-400 mt-1">{result.reason}</p>
        </div>

        <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3.5 space-y-2 text-xs tabular-nums">
          <div className="flex justify-between">
            <span className="text-zinc-400">Elapsed Time</span>
            <span className="font-semibold text-zinc-100">{result.timeElapsedSec.toFixed(1)}s</span>
          </div>
          {result.success && (
            <>
              <div className="flex justify-between">
                <span className="text-zinc-400">Cash Earned</span>
                <span className="font-bold text-emerald-400">
                  +${result.rewardCash.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Reputation XP</span>
                <span className="font-bold text-amber-400">+{result.rewardXp} XP</span>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 pt-2">
          {!result.success && (
            <button
              onClick={() => onRetry(result.missionId)}
              className="px-4 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Retry Mission
            </button>
          )}
          <button
            onClick={onContinue}
            className="px-5 py-2.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-bold cursor-pointer"
          >
            Return to Free Roam
          </button>
        </div>
      </div>
    </div>
  );
};
