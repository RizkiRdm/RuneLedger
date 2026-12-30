/**
 * Modals for Local Projects, Integration Import/Export Boundary, and Architecture/PRD Docs.
 * No sign-up, no sign-in, no cloud accounts.
 */

import { useState } from 'react';
import {
  Copy,
  Download,
  FolderOpen,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PROJECT_TEMPLATES, type TemplateMetadata } from '../domain/templates';
import type { ProjectRecord } from '../domain/types';
import {
  jsonProjectExportAdapter,
  jsonProjectImportAdapter,
} from '../integrations/boundary';
import { downloadTextFile } from '../utils/format';

function ModalFrame({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="panel-shadow max-h-[90dvh] w-full max-w-[720px] overflow-y-auto rounded-t-[16px] bg-white pb-[env(safe-area-inset-bottom)] sm:max-h-[88vh] sm:rounded-[16px] sm:pb-0">
        <div className="sticky top-0 flex items-start justify-between gap-4 border-b border-[#e5e5e5] bg-white px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-[18px] font-semibold tracking-tight text-black">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-[13px] text-[#737373]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] text-[#737373] hover:bg-[#f5f5f5] hover:text-black sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

export function ProjectsModal({
  projects,
  activeProjectId,
  onClose,
  onOpenProject,
  onCreateFromTemplate,
  onDuplicateProject,
  onDeleteProject,
}: {
  projects: ProjectRecord[];
  activeProjectId: string;
  onClose: () => void;
  onOpenProject: (id: string) => void;
  onCreateFromTemplate: (templateId: TemplateMetadata['id']) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
}) {
  return (
    <ModalFrame
      title="Local Projects"
      subtitle="Stored exclusively in your browser local storage. No account required."
      onClose={onClose}
    >
      <div className="space-y-6">
        <div>
          <h3 className="text-[14px] font-medium text-black">
            Saved Projects ({projects.length})
          </h3>
          <ul className="mt-3 space-y-2">
            {projects.map((p) => {
              const active = p.id === activeProjectId;
              return (
                <li
                  key={p.id}
                  className={`flex flex-col gap-2 rounded-[10px] border p-3 sm:flex-row sm:items-center sm:justify-between ${
                    active ? 'border-black bg-[#fafafa]' : 'border-[#e5e5e5] bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-medium text-black">
                      {p.name}
                      {active ? (
                        <span className="ml-2 text-[12px] font-normal text-[#737373]">
                          Active
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[12px] text-[#737373]">
                      {p.model.components.length} components · {p.model.scenarios.length} scenario{p.model.scenarios.length === 1 ? '' : 's'} · v{p.formatVersion}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {!active && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenProject(p.id);
                          onClose();
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-[8px] bg-black px-2.5 text-[12px] font-medium text-[#fafafa] hover:opacity-85"
                      >
                        <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        Open
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDuplicateProject(p.id)}
                      aria-label={`Duplicate ${p.name}`}
                      className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-[#e5e5e5] bg-white px-2.5 text-[12px] font-medium text-[#171717] hover:bg-[#f5f5f5]"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy
                    </button>
                    {projects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteProject(p.id)}
                        aria-label={`Delete ${p.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#e5e5e5] text-[#737373] hover:bg-[#fef2f2] hover:text-[#dc2626]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="border-t border-[#e5e5e5] pt-5">
          <h3 className="text-[14px] font-medium text-black">
            Create New Project from Template
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {PROJECT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  onCreateFromTemplate(tpl.id);
                  onClose();
                }}
                className="flex flex-col items-start rounded-[10px] border border-[#e5e5e5] bg-white p-3.5 text-left transition-colors hover:border-black hover:bg-[#fafafa]"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-[14px] font-medium text-black">{tpl.name}</span>
                  <Plus className="h-4 w-4 shrink-0 text-[#737373]" aria-hidden="true" />
                </div>
                <span className="mt-0.5 text-[12px] text-[#171717]">{tpl.tagline}</span>
                <span className="mt-1 text-[12px] leading-4 text-[#737373]">
                  {tpl.description}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </ModalFrame>
  );
}

export function ImportExportModal({
  project,
  onClose,
  onImportProject,
}: {
  project: ProjectRecord;
  onClose: () => void;
  onImportProject: (imported: ProjectRecord) => void;
}) {
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; message: string; remediation?: string } | null>(null);
  const [permissionConfirmed, setPermissionConfirmed] = useState(true);

  const handleExport = () => {
    const perms = permissionConfirmed ? ['read_project', 'write_export'] : [];
    const res = jsonProjectExportAdapter.execute(project, perms);
    if (!res.ok || !res.data) {
      setFeedback({ type: 'error', message: res.error ?? 'Export failed.', remediation: res.remediation });
      return;
    }
    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
    downloadTextFile(`${slug}.runledger.json`, res.data, 'application/json');
    setFeedback({ type: 'ok', message: `Exported "${slug}.runledger.json" (format v1).` });
  };

  const handleImport = () => {
    const perms = permissionConfirmed ? ['read_project'] : [];
    const res = jsonProjectImportAdapter.execute(importText, perms);
    if (!res.ok || !res.data) {
      setFeedback({
        type: 'error',
        message: res.error ?? 'Import rejected.',
        remediation: res.remediation,
      });
      return;
    }
    onImportProject(res.data);
    setFeedback({
      type: 'ok',
      message: `Validated and imported "${res.data.name}" as a new local project.`,
    });
    setImportText('');
  };

  return (
    <ModalFrame
      title="Import & Export (Integration Boundary)"
      subtitle="Validated, versioned JSON interchange isolated from the simulation engine."
      onClose={onClose}
    >
      <div className="space-y-6">
        <label className="flex items-start gap-2.5 rounded-[10px] bg-[#f5f5f5] p-3 text-[13px]">
          <input
            type="checkbox"
            checked={permissionConfirmed}
            onChange={(e) => setPermissionConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-black"
          />
          <span>
            <span className="font-medium text-black">Allow built-in JSON adapter permissions</span>
            <span className="block text-[12px] text-[#737373]">
              Grants read_project and write_export for format v1 files. Your active project is never modified if an import fails.
            </span>
          </span>
        </label>

        <div className="flex flex-col gap-2 rounded-[10px] border border-[#e5e5e5] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-[14px] font-medium text-black">Export Active Project</h3>
            <p className="text-[12px] text-[#737373]">
              Adapter: {jsonProjectExportAdapter.metadata.id} v{jsonProjectExportAdapter.metadata.version}
            </p>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[26px] bg-black px-4 text-[13px] font-medium text-[#fafafa] hover:opacity-85"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download JSON
          </button>
        </div>

        <div className="space-y-2 rounded-[10px] border border-[#e5e5e5] p-4">
          <h3 className="text-[14px] font-medium text-black">Import Project JSON</h3>
          <p className="text-[12px] text-[#737373]">
            Paste exported JSON below or select a file. Malformed or unsupported versions are safely rejected.
          </p>
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              file.text().then((txt) => setImportText(txt)).catch(() => {
                setFeedback({ type: 'error', message: 'Could not read selected file.' });
              });
            }}
            className="block text-[12px] text-[#737373] file:mr-3 file:rounded-[6px] file:border file:border-[#e5e5e5] file:bg-[#f5f5f5] file:px-2.5 file:py-1 file:text-[12px] file:font-medium file:text-black"
          />
          <textarea
            aria-label="Project JSON payload"
            rows={6}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='{"formatVersion": 1, ...}'
            className="w-full rounded-[8px] border border-[#e5e5e5] bg-[#fafafa] p-3 font-mono text-[12px] text-black focus:border-black focus:outline-none"
          />
          <button
            type="button"
            disabled={importText.trim().length === 0}
            onClick={handleImport}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#f5f5f5] px-3.5 text-[13px] font-medium text-[#171717] hover:bg-[#eaeaea] disabled:opacity-40"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Validate & Import as New Project
          </button>
        </div>

        {feedback && (
          <div
            role="status"
            className={`rounded-[10px] border p-3 text-[13px] ${
              feedback.type === 'ok'
                ? 'border-[#bae6fd] bg-[#f0f9ff] text-[#075985]'
                : 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]'
            }`}
          >
            <div className="font-medium">{feedback.message}</div>
            {feedback.remediation && (
              <div className="mt-0.5 text-[12px] opacity-90">{feedback.remediation}</div>
            )}
          </div>
        )}
      </div>
    </ModalFrame>
  );
}

export function DocsModal({
  initialTab = 'architecture',
  onClose,
}: {
  initialTab?: 'architecture' | 'prd' | 'limits';
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'architecture' | 'prd' | 'limits'>(initialTab);

  return (
    <ModalFrame
      title="Runledger Architecture & Scope"
      subtitle="ICM-structured modular monolith. Local-first, deterministic, zero LLM in MVP."
      onClose={onClose}
    >
      <div className="space-y-5">
        <div
          role="tablist"
          className="inline-grid h-8 grid-cols-3 rounded-[10px] bg-[#f5f5f5] p-1"
        >
          {(
            [
              { id: 'architecture', label: 'Architecture' },
              { id: 'prd', label: 'PRD Scope' },
              { id: 'limits', label: 'Limits' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-[6px] px-3 text-[12px] font-medium transition-colors ${
                tab === t.id ? 'bg-white text-black shadow-xs' : 'text-[#737373] hover:text-black'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'architecture' && (
          <div className="space-y-3 text-[14px] leading-6 text-[#171717]">
            <p>
              <strong className="font-semibold text-black">Runledger v2.0</strong> follows a modular monolith organized with ICM workspace conventions
              (<span className="font-mono text-[12px]">AGENTS.md</span>,{' '}
              <span className="font-mono text-[12px]">CONTEXT.md</span>,{' '}
              <span className="font-mono text-[12px]">map/</span>,{' '}
              <span className="font-mono text-[12px]">_shared/</span>,{' '}
              <span className="font-mono text-[12px]">stages/</span>).
            </p>
            <ul className="list-disc space-y-1.5 pl-5 text-[13px] text-[#737373]">
              <li><strong className="text-black">Model & Validation:</strong> <span className="font-mono">src/domain/</span> defines typed components, ports, templates, plain-English takeaways, and the bidirectional React Flow graph adapter (<span className="font-mono">flowAdapter.ts</span>).</li>
              <li><strong className="text-black">Rules:</strong> <span className="font-mono">src/rules/</span> provides a visual dropdown builder synced with a bounded recursive-descent expression evaluator (zero arbitrary code execution).</li>
              <li><strong className="text-black">Probability:</strong> <span className="font-mono">src/probability/rng.ts</span> isolates seeded mulberry32 Bernoulli sampling.</li>
              <li><strong className="text-black">Engine & Playback:</strong> <span className="font-mono">src/engine/</span> runs a deterministic min-heap event queue and compiles ordered event logs into Motion animation frames (<span className="font-mono">playback.ts</span>) so visuals never alter outcomes.</li>
              <li><strong className="text-black">Graph UI & Onboarding:</strong> <span className="font-mono">@xyflow/react</span> powers the desktop node canvas (paired with a mobile card-list view), and <span className="font-mono">src/onboarding/</span> drives the replayable spotlight tour.</li>
              <li><strong className="text-black">Persistence & Boundary:</strong> <span className="font-mono">src/persistence/</span>, <span className="font-mono">src/pwa/</span>, and <span className="font-mono">src/integrations/</span> isolate local storage, offline PWA support, and JSON/CSV import/export.</li>
            </ul>
          </div>
        )}

        {tab === 'prd' && (
          <div className="space-y-2 text-[13px] leading-5 text-[#737373]">
            <p className="text-[#171717]">
              Runledger v2.0 implements MVP capabilities <span className="font-mono">CAP-001</span> through <span className="font-mono">CAP-010</span> and requirements <span className="font-mono">REQ-001</span> through <span className="font-mono">REQ-020</span>, plus v2.0 usability upgrades: spotlight onboarding tour, React Flow node editor, Motion-powered live simulation playback with speed/Skip controls, launch demand waves, visual rule builder, plain-English takeaways, and comparison charts.
            </p>
            <p>
              Explicitly excluded: user accounts, sign-up/sign-in, cloud sync, collaboration,
              LLM or AI recommendations, live payment/banking/POS integrations, and unrestricted plugin execution.
            </p>
          </div>
        )}

        {tab === 'limits' && (
          <div className="space-y-3 text-[13px] leading-6 text-[#737373]">
            <p className="text-[#171717]">
              Runledger is an experimentation and decision-support tool. Simulated results reflect only your configured assumptions and do not guarantee real-world outcomes.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Product release is <span className="font-mono">v2.0</span>; the simulation engine reproducibility version remains <span className="font-mono">1.0.0</span> so saved seeds keep producing identical outcomes.</li>
              <li>Changes to <span className="font-mono">ENGINE_VERSION</span>, draw order, or platform floating-point behavior may alter downstream stochastic draws.</li>
              <li>Live node animations replay sampled frames from the completed immutable event log and never recalculate or alter reported metrics—clicking <strong>Skip to Results</strong> always reveals the exact same outcome.</li>
              <li>Browser <span className="font-mono">localStorage</span> retains up to 10 recent run snapshots per scenario; export JSON files for long-term archives.</li>
              <li>Event logs cap recorded UI rows at 1,500 per run while the engine tracks full aggregate counters up to your configured <span className="font-mono">maxEvents</span> limit.</li>
            </ul>
          </div>
        )}
      </div>
    </ModalFrame>
  );
}
