import { describe, expect, it } from 'vitest';
import { createElectronNotifier, type NotificationLike } from './notifications';

class FakeNotification implements NotificationLike {
  shown = false;
  private listeners: Record<string, (() => void)[]> = {};
  constructor(readonly options: { title: string; body: string }) {}
  on(event: 'click' | 'close' | 'failed', listener: () => void): this {
    (this.listeners[event] ??= []).push(listener);
    return this;
  }
  show(): void {
    this.shown = true;
  }
  emit(event: string): void {
    for (const listener of this.listeners[event] ?? []) listener();
  }
}

const NOTE = { title: 'Entretien à 14:00', body: 'Acme', url: 'http://localhost:18742/candidatures/3' };

function setup(supported = true) {
  const created: FakeNotification[] = [];
  const opened: string[] = [];
  const notifier = createElectronNotifier({
    supported: () => supported,
    create: (options) => {
      const n = new FakeNotification(options);
      created.push(n);
      return n;
    },
    open: (url) => opened.push(url),
  });
  return { notifier, created, opened };
}

describe('notifications de l’application de bureau', () => {
  it('affiche la notification et ouvre la page visée au clic', async () => {
    const { notifier, created, opened } = setup();
    expect(await notifier.send(NOTE)).toBe(true);
    expect(created[0]!.options).toEqual({ title: NOTE.title, body: NOTE.body });
    expect(created[0]!.shown).toBe(true);
    created[0]!.emit('click');
    expect(opened).toEqual([NOTE.url]);
  });

  it('garde chaque notification jusqu’à sa fermeture : sinon le clic serait perdu', async () => {
    const { notifier, created } = setup();
    await notifier.send(NOTE);
    await notifier.send(NOTE);
    expect(notifier.pending()).toBe(2);
    created[0]!.emit('close');
    created[1]!.emit('failed');
    expect(notifier.pending()).toBe(0);
  });

  it('renonce quand le système n’affiche pas de notifications', async () => {
    const { notifier, created } = setup(false);
    expect(await notifier.send(NOTE)).toBe(false);
    expect(created).toHaveLength(0);
  });
});
