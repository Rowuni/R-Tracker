import { useEffect, useRef, useState } from 'react';
import type { Application } from '@shared/schema';
import { t } from '@/lib/i18n';
import { useUpdateApplication } from '@/lib/queries';
import { Card } from './card';

/** Bloc-notes : ce qu'on y écrit est gardé dès qu'on en sort, même en fermant la page. */
export function Notepad({ app }: { app: Application }) {
  const { mutate } = useUpdateApplication();
  const [text, setText] = useState(app.notes);
  const [seen, setSeen] = useState(app.notes);
  // Notes changées ailleurs, dans la fiche complète par exemple : on les reprend, sauf si l'on écrivait ici.
  if (seen !== app.notes) {
    setSeen(app.notes);
    if (text === seen) setText(app.notes);
  }
  const save = () => {
    if (text !== app.notes) mutate({ id: app.id, patch: { notes: text } });
  };
  const latest = useRef(save);
  useEffect(() => { latest.current = save; });
  useEffect(() => () => latest.current(), []);
  return (
    <Card title={t('Notes')} icon="pencil" className="min-h-44 flex-1">
      <textarea
        aria-label={t('Notes')}
        value={text}
        maxLength={10_000}
        placeholder={t('Un nom, une impression, une question à poser. Écrivez ici, c’est gardé tout seul.')}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        className="w-full flex-1 resize-none bg-[repeating-linear-gradient(#0000_0_1.6875rem,var(--g-line)_1.6875rem_1.75rem)] bg-local px-3 text-[0.9375rem] leading-7 outline-none placeholder:text-(--g-dim)"
      />
    </Card>
  );
}
