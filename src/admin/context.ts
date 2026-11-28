import { createContext, useContext } from 'react';
import type { AdminData } from './data';
import type { ToastItem } from './ui';

export interface AdminApi {
  data: AdminData;
  refresh: (silent?: boolean) => Promise<boolean>;
  notify: (message: string, kind?: ToastItem['kind']) => void;
  commitJson: (path: string, value: unknown, message: string) => Promise<void>;
  commitText: (path: string, content: string, message: string, sha?: string) => Promise<string>;
  bumpDrafts: () => void;
  navigate: (hash: string) => void;
}

export const AdminContext = createContext<AdminApi | null>(null);

export function useAdmin(): AdminApi {
  const context = useContext(AdminContext);
  if (!context) throw new Error('Admin context is not available.');
  return context;
}
