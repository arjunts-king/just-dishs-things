import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Palette,
  RotateCcw,
  Sparkles,
  Upload,
  User,
} from 'lucide-react';
import { usePlanner } from '../store/PlannerContext';
import { get2027GoalsProgress, getEarnedMedals } from '../store/selectors';
import { toLocalDateKey } from '../utils/date';
import { GlassCard } from '../components/ui/GlassCard';
import { Modal } from '../components/ui/Modal';
import { PillButton } from '../components/ui/PillButton';
import { DotMatrixNumber } from '../components/ui/DotMatrixNumber';
import { THEME_OPTIONS } from '../components/layout/Sidebar';

export const MeView: React.FC = () => {
  const { state, setActiveSection, actions } = usePlanner();
  const headingId = useId();
  const nameInputId = useId();
  const waterInputId = useId();
  const stepsInputId = useId();
  const readingInputId = useId();
  const importTextareaId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [nameDraft, setNameDraft] = useState(state.profile.name);
  const [waterGoalDraft, setWaterGoalDraft] = useState(
    String(state.profile.dailyWaterGoalMl)
  );
  const [stepsGoalDraft, setStepsGoalDraft] = useState(
    String(state.profile.dailyStepsGoal)
  );
  const [readingGoalDraft, setReadingGoalDraft] = useState(
    String(state.profile.dailyReadingGoalPages)
  );
  const [profileStatus, setProfileStatus] = useState<string | null>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const todayKey = toLocalDateKey(new Date());
  const goalsProgress = get2027GoalsProgress(state);
  const medals = getEarnedMedals(state, todayKey);

  useEffect(() => {
    setNameDraft(state.profile.name);
    setWaterGoalDraft(String(state.profile.dailyWaterGoalMl));
    setStepsGoalDraft(String(state.profile.dailyStepsGoal));
    setReadingGoalDraft(String(state.profile.dailyReadingGoalPages));
  }, [
    state.profile.name,
    state.profile.dailyWaterGoalMl,
    state.profile.dailyStepsGoal,
    state.profile.dailyReadingGoalPages,
  ]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const name = nameDraft.trim() || 'Dish';
    const dailyWaterGoalMl = Math.max(
      500,
      Number.parseInt(waterGoalDraft, 10) || state.profile.dailyWaterGoalMl
    );
    const dailyStepsGoal = Math.max(
      1000,
      Number.parseInt(stepsGoalDraft, 10) || state.profile.dailyStepsGoal
    );
    const dailyReadingGoalPages = Math.max(
      1,
      Number.parseInt(readingGoalDraft, 10) ||
        state.profile.dailyReadingGoalPages
    );

    actions.updateProfile({
      name,
      dailyWaterGoalMl,
      dailyStepsGoal,
      dailyReadingGoalPages,
    });
    setProfileStatus('Profile and daily targets saved.');
  };

  const handleExportDownload = () => {
    const json = actions.exportData();
    if (typeof URL.createObjectURL === 'function') {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `just-dishs-things-backup-${todayKey}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
    setProfileStatus('Exported planner backup JSON.');
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(actions.exportData());
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      setProfileStatus('Clipboard unavailable; use Export JSON download.');
    }
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = actions.importState(importText);
    if (res.ok) {
      setImportStatus('Backup imported successfully!');
      setImportOpen(false);
      setProfileStatus('Restored state from JSON backup.');
    } else {
      setImportStatus(res.error);
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = actions.importState(text);
      if (res.ok) {
        setImportOpen(false);
        setProfileStatus(`Imported backup from ${file.name}.`);
      } else {
        setImportStatus(res.error);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmReset = () => {
    actions.resetData();
    setConfirmResetOpen(false);
    setProfileStatus('Reset planner to initial sample data.');
  };

  return (
    <div className="space-y-5 sm:space-y-6 pb-8">
      <GlassCard
        as="section"
        variant="elevated"
        aria-labelledby={headingId}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#FCE7F3]">
              Just Dish&apos;s Things · Profile &amp; Data
            </p>
            <h1
              id={headingId}
              className="font-[var(--font-display)] text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-0.5"
            >
              Me
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white/10 border border-white/20 px-3.5 py-2 flex items-center gap-2">
              <DotMatrixNumber
                value={goalsProgress.percent}
                unit="%"
                size="sm"
                ariaLabel="2027 goals progress"
              />
              <span className="text-xs font-bold text-white/90">
                2027 Goals
              </span>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/20 px-3.5 py-2 flex items-center gap-2">
              <DotMatrixNumber
                value={medals.filter((m) => m.earned).length}
                size="sm"
                ariaLabel="Earned medals"
              />
              <span className="text-xs font-bold text-white/90">Medals</span>
            </div>
          </div>
        </div>

        {profileStatus && (
          <p role="status" className="text-xs font-bold text-[#FCE7F3]">
            {profileStatus}
          </p>
        )}
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Profile & Targets */}
        <GlassCard as="section" className="lg:col-span-7 space-y-4">
          <div className="flex items-center gap-2.5">
            <User className="w-5 h-5 text-[#FCE7F3]" aria-hidden="true" />
            <h2 className="font-[var(--font-display)] text-xl font-extrabold text-white">
              Profile &amp; Daily Targets
            </h2>
          </div>

          <form noValidate onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label
                htmlFor={nameInputId}
                className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
              >
                Display Name
              </label>
              <input
                id={nameInputId}
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor={waterInputId}
                  className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
                >
                  Daily Water Goal (ml)
                </label>
                <input
                  id={waterInputId}
                  type="number"
                  min={500}
                  step={250}
                  value={waterGoalDraft}
                  onChange={(e) => setWaterGoalDraft(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white"
                />
              </div>

              <div>
                <label
                  htmlFor={stepsInputId}
                  className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
                >
                  Daily Steps Goal
                </label>
                <input
                  id={stepsInputId}
                  type="number"
                  min={1000}
                  step={500}
                  value={stepsGoalDraft}
                  onChange={(e) => setStepsGoalDraft(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white"
                />
              </div>

              <div>
                <label
                  htmlFor={readingInputId}
                  className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
                >
                  Daily Reading Goal (pages)
                </label>
                <input
                  id={readingInputId}
                  type="number"
                  min={1}
                  value={readingGoalDraft}
                  onChange={(e) => setReadingGoalDraft(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <PillButton
                variant="glass"
                size="sm"
                onClick={() => setActiveSection('goals')}
                icon={<Sparkles className="w-4 h-4" aria-hidden="true" />}
              >
                Open 2027 Goals
              </PillButton>
              <PillButton type="submit" variant="solid-white" size="md">
                Save Profile
              </PillButton>
            </div>
          </form>
        </GlassCard>

        {/* Theme & Backup */}
        <div className="lg:col-span-5 space-y-5">
          <GlassCard as="section" className="space-y-4">
            <div className="flex items-center gap-2.5">
              <Palette className="w-5 h-5 text-[#FCE7F3]" aria-hidden="true" />
              <h2 className="font-[var(--font-display)] text-xl font-extrabold text-white">
                Theme Preset
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              {THEME_OPTIONS.map((t) => {
                const active = state.profile.theme === t.id;
                const swatchColor =
                  t.id === 'magenta-bloom'
                    ? '#D9468F'
                    : t.id === 'velvet-plum'
                    ? '#7E22CE'
                    : '#FB7185';
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      actions.setTheme(t.id);
                      setProfileStatus(`Switched theme to ${t.label}.`);
                    }}
                    className={`min-h-[46px] rounded-2xl px-4 py-2.5 border flex items-center justify-between transition-all cursor-pointer ${
                      active
                        ? 'bg-white text-[#5A0E31] border-white font-extrabold shadow-lg'
                        : 'bg-white/10 text-white border-white/20 hover:bg-white/18 font-bold'
                    }`}
                  >
                    <span className="flex items-center gap-3 text-sm">
                      <span
                        className="w-5 h-5 rounded-full border border-white/40 shrink-0"
                        style={{ backgroundColor: swatchColor }}
                        aria-hidden="true"
                      />
                      {t.label}
                    </span>
                    {active && <Check className="w-4 h-4" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </GlassCard>

          <GlassCard as="section" className="space-y-4">
            <h2 className="font-[var(--font-display)] text-xl font-extrabold text-white">
              Data &amp; Backup
            </h2>
            <p className="text-xs font-semibold text-white/80">
              Everything is saved locally in your browser. Export a JSON backup anytime.
            </p>

            <div className="flex flex-wrap gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileImport}
                aria-label="Import JSON file"
                className="sr-only"
              />
              <PillButton
                variant="solid-white"
                size="md"
                onClick={handleExportDownload}
                icon={<Download className="w-4 h-4" aria-hidden="true" />}
              >
                Export JSON
              </PillButton>

              <PillButton
                variant="glass"
                size="md"
                onClick={() => setExportOpen(true)}
              >
                Preview JSON
              </PillButton>

              <PillButton
                variant="glass"
                size="md"
                onClick={handleCopyJson}
                icon={
                  copiedJson ? (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  )
                }
              >
                {copiedJson ? 'Copied!' : 'Copy JSON'}
              </PillButton>

              <PillButton
                variant="glass"
                size="md"
                onClick={() => {
                  setImportStatus(null);
                  setImportText('');
                  setImportOpen(true);
                }}
                icon={<Upload className="w-4 h-4" aria-hidden="true" />}
              >
                Import JSON
              </PillButton>

              <PillButton
                variant="glass"
                size="md"
                onClick={() => setConfirmResetOpen(true)}
                icon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
              >
                Reset to Defaults
              </PillButton>
            </div>

            {importStatus && !importOpen && (
              <p role="alert" className="text-xs font-bold text-rose-200">
                {importStatus}
              </p>
            )}
          </GlassCard>
        </div>
      </div>

      {/* Export JSON Modal */}
      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Export Planner JSON"
        subtitle="Download or copy your full Just Dish's Things backup"
      >
        <div className="space-y-4">
          <pre className="max-h-48 overflow-auto rounded-xl bg-black/30 border border-white/15 p-3 text-[11px] font-mono text-white/90">
            {exportOpen ? actions.exportData() : ''}
          </pre>
          <div className="flex flex-wrap justify-end gap-2">
            <PillButton
              variant="glass"
              size="md"
              onClick={handleCopyJson}
              icon={
                copiedJson ? (
                  <Check className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4" aria-hidden="true" />
                )
              }
            >
              {copiedJson ? 'Copied!' : 'Copy JSON'}
            </PillButton>
            <PillButton
              variant="solid-white"
              size="md"
              onClick={handleExportDownload}
              icon={<Download className="w-4 h-4" aria-hidden="true" />}
            >
              Download .json
            </PillButton>
          </div>
        </div>
      </Modal>

      {/* Import JSON Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import JSON Backup"
        subtitle="Upload a .json backup file or paste exported JSON"
      >
        <form noValidate onSubmit={handleImportSubmit} className="space-y-4">
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileImport}
              className="block w-full text-xs font-bold text-white file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:bg-white file:text-[#5A0E31] file:font-extrabold file:cursor-pointer"
            />
          </div>

          <div>
            <label
              htmlFor={importTextareaId}
              className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
            >
              Or paste JSON
            </label>
            <textarea
              id={importTextareaId}
              rows={5}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='{"schemaVersion":1,...}'
              className="w-full rounded-xl bg-white/12 border border-white/25 px-3.5 py-2.5 text-xs font-mono text-white placeholder:text-white/50"
            />
          </div>

          {importStatus && (
            <p role="alert" className="text-xs font-bold text-rose-200">
              {importStatus}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <PillButton
              variant="glass"
              size="md"
              onClick={() => setImportOpen(false)}
            >
              Cancel
            </PillButton>
            <PillButton type="submit" variant="solid-white" size="md">
              Restore Backup
            </PillButton>
          </div>
        </form>
      </Modal>

      {/* Confirm Reset Modal */}
      <Modal
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="Reset to Defaults?"
        subtitle="This replaces your current localStorage data with the initial 2027 sample planner."
      >
        <div className="flex justify-end gap-2 pt-2">
          <PillButton
            variant="glass"
            size="md"
            onClick={() => setConfirmResetOpen(false)}
          >
            Cancel
          </PillButton>
          <PillButton
            variant="solid-white"
            size="md"
            onClick={handleConfirmReset}
          >
            Confirm
          </PillButton>
        </div>
      </Modal>
    </div>
  );
};
