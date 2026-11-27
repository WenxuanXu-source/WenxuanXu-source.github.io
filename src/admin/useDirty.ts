import { useEffect } from 'react';

export function useDirty(dirty: boolean) {
  useEffect(() => {
    (window as unknown as { __wxbDirty?: boolean }).__wxbDirty = dirty;
    const handler = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => {
      (window as unknown as { __wxbDirty?: boolean }).__wxbDirty = false;
      window.removeEventListener('beforeunload', handler);
    };
  }, [dirty]);
}
