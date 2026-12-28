import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { t } from '@/lib/i18n';
import { UPDATED_KEY, waitForVersion } from '@/lib/restart';

/** Une version vient d'être installée : R-Tracker redémarre, puis la page se recharge. */
export function useRestart() {
  const [restart, setRestart] = useState<{ version: string; stalled: boolean } | null>(null);

  useEffect(() => {
    const updated = sessionStorage.getItem(UPDATED_KEY);
    if (updated === null) return;
    sessionStorage.removeItem(UPDATED_KEY);
    toast.success(t('R-Tracker {0} est installé.', updated));
  }, []);

  async function follow({ version }: { version: string }): Promise<void> {
    setRestart({ version, stalled: false });
    const back = await waitForVersion(version, { read: async () => (await api.getSystem()).version });
    if (back) {
      sessionStorage.setItem(UPDATED_KEY, version);
      window.location.reload();
    } else {
      setRestart({ version, stalled: true });
    }
  }

  return { restart, follow };
}
