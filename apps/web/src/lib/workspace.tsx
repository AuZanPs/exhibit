import { createContext, useContext, type ReactNode } from 'react';
import type { MeView, WorkspaceSummary } from '@exhibit/shared';

export type WorkspaceContextValue = {
  wid: string;
  me: MeView;
  workspace: WorkspaceSummary;
  /** Editors and owners can write; viewers only read. */
  canEdit: boolean;
  /** Settings and billing are owner only. */
  isOwner: boolean;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ value, children }: { value: WorkspaceContextValue; children: ReactNode }) {
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

/** The workspace the current /w/:wid route belongs to. Only valid inside the app layout. */
export function useWs(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error('useWs must be used inside the workspace layout');
  return value;
}

export const wsPath = (wid: string, path = '') => `/w/${encodeURIComponent(wid)}${path}`;
