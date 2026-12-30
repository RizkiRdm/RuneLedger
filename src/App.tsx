/**
 * Root application router between the standalone Soft Structuralism Landing Page
 * and the local-first Runledger v3.0 Workbench.
 * Zero authentication, zero sign-up/sign-in, zero backend required in web preview.
 * Supports `?autostart=1` to open straight into the simulation workspace.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { createProjectFromTemplate, type TemplateMetadata } from './domain/templates';
import type { ProjectRecord } from './domain/types';
import {
  loadProjectsFromRepository,
  saveProjectsToRepository,
  type StorageBackendKind,
} from './persistence/repository';
import { loadProjectsFromStorage } from './persistence/storage';
import { LandingPage } from './components/LandingPage';
import { DocsModal } from './components/Modals';
import {
  IOSInstallGuideModal,
  PWAInstallBanner,
  PWAInstallButton,
  PWANotificationCenter,
} from './components/PWAControls';
import { WorkspaceShell } from './components/WorkspaceShell';
import { usePWA } from './pwa/usePWA';
import { useAppUpdater } from './updates/useAppUpdater';

function initializeState(): {
  projects: ProjectRecord[];
  activeProjectId: string;
  warning?: string;
} {
  const loaded = loadProjectsFromStorage();
  if (loaded.projects.length > 0) {
    const validActive = loaded.projects.find((p) => p.id === loaded.activeProjectId);
    return {
      projects: loaded.projects,
      activeProjectId: validActive?.id ?? loaded.projects[0].id,
      warning: loaded.warning,
    };
  }
  const starter = createProjectFromTemplate('online_store', 'proj-starter-online-store');
  return {
    projects: [starter],
    activeProjectId: starter.id,
    warning: loaded.warning,
  };
}

export default function App() {
  const [initial] = useState(initializeState);
  const [projects, setProjects] = useState<ProjectRecord[]>(initial.projects);
  const [activeProjectId, setActiveProjectId] = useState<string>(initial.activeProjectId);
  const [storageBackend, setStorageBackend] = useState<StorageBackendKind>('indexeddb');
  const [storageHydrated, setStorageHydrated] = useState<boolean>(false);
  const [storageWarning, setStorageWarning] = useState<string | undefined>(initial.warning);
  const [view, setView] = useState<'landing' | 'workspace'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return 'workspace';
      }
    }
    return 'landing';
  });
  const [docsTab, setDocsTab] = useState<'architecture' | 'prd' | 'limits' | null>(null);
  const pwa = usePWA({ suppressUpdateNotification: true });
  const latestStateRef = useRef({ projects, activeProjectId, storageBackend });

  useEffect(() => {
    latestStateRef.current = { projects, activeProjectId, storageBackend };
  }, [projects, activeProjectId, storageBackend]);

  // Hydrate from SQLite daemon (if running locally) or IndexedDB (auto-migrating legacy localStorage)
  useEffect(() => {
    let active = true;
    void loadProjectsFromRepository().then((loaded) => {
      if (!active) return;
      setStorageBackend(loaded.backend);
      if (loaded.projects.length > 0) {
        setProjects(loaded.projects);
        const validActive = loaded.projects.find((p) => p.id === loaded.activeProjectId);
        setActiveProjectId(validActive?.id ?? loaded.projects[0].id);
      }
      if (loaded.warning) {
        setStorageWarning(loaded.warning);
      } else if (loaded.migratedFromLegacy) {
        setStorageWarning(
          'Your existing projects were upgraded safely to high-capacity IndexedDB storage.'
        );
      }
      setStorageHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const flushSaveNow = useCallback(async () => {
    const snap = latestStateRef.current;
    return saveProjectsToRepository(snap.storageBackend, snap.projects, snap.activeProjectId);
  }, []);

  const updater = useAppUpdater({
    pwaUpdateReady: pwa.needRefresh,
    onApplyPwaUpdate: pwa.applyPwaUpdate,
    onFlushPendingSaves: async () => {
      await flushSaveNow();
    },
  });

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ?? projects[0];

  // Debounced auto-persist across IndexedDB / SQLite daemon
  useEffect(() => {
    if (!storageHydrated) return;
    const timer = window.setTimeout(() => {
      void saveProjectsToRepository(storageBackend, projects, activeProjectId);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [projects, activeProjectId, storageBackend, storageHydrated]);

  const handleSaveAll = useCallback(async (): Promise<{ ok: true } | { ok: false; message: string }> => {
    const res = await saveProjectsToRepository(storageBackend, projects, activeProjectId);
    if (res.ok) return { ok: true };
    return { ok: false, message: res.message };
  }, [projects, activeProjectId, storageBackend]);

  const handleCreateProject = useCallback((templateId: TemplateMetadata['id']) => {
    const created = createProjectFromTemplate(templateId);
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setView('workspace');
  }, []);

  const handleOpenWorkspace = useCallback(
    (templateId?: TemplateMetadata['id']) => {
      if (templateId) {
        const existing = projects.find((p) => p.templateId === templateId);
        if (existing) {
          setActiveProjectId(existing.id);
        } else {
          const created = createProjectFromTemplate(templateId);
          setProjects((prev) => [created, ...prev]);
          setActiveProjectId(created.id);
        }
      }
      setView('workspace');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [projects]
  );

  const handleDuplicateProject = useCallback(
    (id: string) => {
      const source = projects.find((p) => p.id === id);
      if (!source) return;
      const now = new Date().toISOString();
      const copy: ProjectRecord = {
        ...structuredClone(source),
        id: `proj-copy-${Date.now().toString(36)}`,
        name: `${source.name} (Copy)`,
        createdAt: now,
        updatedAt: now,
      };
      setProjects((prev) => [copy, ...prev]);
      setActiveProjectId(copy.id);
    },
    [projects]
  );

  const handleDeleteProject = useCallback(
    (id: string) => {
      setProjects((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((p) => p.id !== id);
        if (activeProjectId === id) {
          setActiveProjectId(next[0].id);
        }
        return next;
      });
    },
    [activeProjectId]
  );

  const handleImportProject = useCallback((imported: ProjectRecord) => {
    setProjects((prev) => [imported, ...prev]);
    setActiveProjectId(imported.id);
  }, []);

  const handleUpdateProject = useCallback(
    (id: string, updaterFn: (prev: ProjectRecord) => ProjectRecord) => {
      setProjects((prev) => prev.map((p) => (p.id === id ? updaterFn(p) : p)));
    },
    []
  );

  const installBanner = (
    <PWAInstallBanner
      visible={pwa.showInstallBanner}
      isIOS={pwa.isIOS}
      onInstall={() => {
        void pwa.triggerInstall();
      }}
      onDismiss={pwa.dismissBanner}
    />
  );

  return (
    <>
      {view === 'landing' ? (
        <LandingPage
          onOpenWorkspace={handleOpenWorkspace}
          onOpenDocs={(tab) => setDocsTab(tab ?? 'architecture')}
          savedProjectCount={projects.length}
          installButton={
            <PWAInstallButton
              visible={pwa.showHeaderInstallButton}
              isIOS={pwa.isIOS}
              variant="landing"
              onClick={() => {
                void pwa.triggerInstall();
              }}
            />
          }
          installBanner={installBanner}
        />
      ) : (
        <WorkspaceShell
          key={activeProject.id}
          projects={projects}
          activeProject={activeProject}
          storageBackend={storageBackend}
          storageWarning={storageWarning}
          updater={updater}
          onBackToLanding={() => {
            setView('landing');
            window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
          }}
          onOpenDocs={(tab) => setDocsTab(tab ?? 'architecture')}
          onSelectProject={setActiveProjectId}
          onCreateProject={handleCreateProject}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
          onImportProject={handleImportProject}
          onUpdateProject={handleUpdateProject}
          onSaveAll={handleSaveAll}
          installButton={
            <PWAInstallButton
              visible={pwa.showHeaderInstallButton}
              isIOS={pwa.isIOS}
              variant="workspace"
              onClick={() => {
                void pwa.triggerInstall();
              }}
            />
          }
          installBanner={installBanner}
        />
      )}

      {docsTab && (
        <DocsModal initialTab={docsTab} onClose={() => setDocsTab(null)} />
      )}

      <IOSInstallGuideModal open={pwa.showIOSGuide} onClose={pwa.closeIOSGuide} />

      <PWANotificationCenter
        notifications={pwa.notifications}
        onAction={(id) => {
          void pwa.handleNotificationAction(id);
        }}
        onDismiss={pwa.dismissNotificationById}
        offsetBottom={view === 'workspace'}
      />
    </>
  );
}
