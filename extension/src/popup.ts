import { AppError, DEFAULT_BASE, JOB_BOARDS, callApp, isLocalBase, loadBase } from './api';
import { collectPage, type PageSnapshot } from './collect';
import type { DuplicateReason } from '../../shared/duplicates';
import { browserLang, message, type MessageKey } from './messages';
import { snapshotToDraft, type Lang, type OfferDraft } from './offer';

interface Status {
  version: string;
  language: Lang;
  inbox: string;
}

interface Match {
  id: string;
  company: string;
  position: string;
  status: string;
  reason: DuplicateReason;
  canApply: boolean;
}

let lang: Lang = browserLang();
let base = DEFAULT_BASE;
const root = document.getElementById('app')!;
const m = (key: MessageKey, ...args: string[]) => message(lang, key, ...args);

const call = <T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> => callApp<T>(base, method, path, body);

async function readPage(): Promise<{ snapshot: PageSnapshot | null; url: string }> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url && /^https?:/.test(tab.url) ? tab.url : '';
  if (tab?.id === undefined || !url) return { snapshot: null, url };
  try {
    const [injection] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: collectPage });
    return { snapshot: injection?.result ?? null, url };
  } catch {
    return { snapshot: null, url }; // page protégée (boutique d'extensions, PDF…)
  }
}

/**
 * La fenêtre de l'application si elle en a une, sinon un onglet, y compris avec une application trop
 * ancienne pour « /open » (404). Sans réponse, pas d'onglet : la fenêtre de l'extension dit ce qui ne
 * va pas (application fermée, code renouvelé).
 */
function openInApp(page: 'pipeline' | 'tri', app?: string): void {
  const path = app === undefined ? `/${page}` : `/${page}?app=${encodeURIComponent(app)}`;
  void call<{ opened: boolean }>('POST', '/open', { page, ...(app !== undefined && { app }) })
    .catch((error: unknown) => {
      if (error instanceof AppError && error.status === 404) return { opened: false };
      throw error;
    })
    .then(
      async ({ opened }) => {
        if (!opened) await chrome.tabs.create({ url: `${base}${path}` });
        window.close();
      },
      () => start(),
    );
}

type Child = Node | string | null | false;

/** Textes de la page : textContent uniquement, jamais innerHTML. */
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  Object.assign(el, props);
  for (const child of children) if (child) el.append(child);
  return el;
}

function show(...children: Child[]): void {
  root.replaceChildren(
    h('header', {}, h('img', { src: 'icons/icon-32.png', alt: '' }), h('h1', { textContent: m('title') })),
    ...children.filter((c): c is Node | string => Boolean(c)),
  );
}

function appliedButton(id: string, label: string, className = 'secondary'): HTMLButtonElement {
  const button = h('button', { type: 'button', className, textContent: label });
  button.addEventListener('click', () => {
    button.disabled = true;
    call<{ status: string }>('POST', '/applied', { id })
      .then(({ status }) => button.replaceWith(h('p', { className: 'success', textContent: m('appliedDone', status) })))
      .catch((err: unknown) => {
        button.replaceWith(h('p', { className: 'error', textContent: m('appliedError', err instanceof Error ? err.message : String(err)) }));
      });
  });
  return button;
}

interface Answer {
  label: string;
  text: string;
}

/** Une candidature se remplit souvent sur le site de l'entreprise : les réponses se copient d'ici. */
function answersSection(): HTMLElement {
  const section = h('details', { className: 'answers', hidden: true });
  // Application plus ancienne (404) ou aucune réponse : la section reste cachée.
  void call<{ answers: Answer[] }>('GET', '/answers').then(({ answers }) => {
    if (answers.length === 0) return;
    section.replaceChildren(h('summary', { textContent: m('answersTitle') }), ...answers.map(({ label, text }) => {
      const copy = h('button', { type: 'button', className: 'secondary', textContent: label, title: text });
      copy.addEventListener('click', () => {
        void navigator.clipboard.writeText(text).then(
          () => { copy.textContent = m('copied', label); setTimeout(() => { copy.textContent = label; }, 1_500); },
          () => { copy.textContent = m('copyRefused'); },
        );
      });
      return copy;
    }));
    section.hidden = false;
  }, () => undefined);
  return section;
}

function badgesSection(): HTMLElement {
  const section = h('section', { className: 'badges' });
  const origins = [...JOB_BOARDS];
  const render = (enabled: boolean) => {
    const toggle = h('button', { type: 'button', className: 'link', textContent: m(enabled ? 'badgesDisable' : 'badgesEnable') });
    toggle.addEventListener('click', () => {
      // Doit rester dans le clic : le navigateur exige un geste de l'utilisateur.
      const change = enabled ? chrome.permissions.remove({ origins }) : chrome.permissions.request({ origins });
      void change.then(() => chrome.permissions.contains({ origins })).then(render, () => render(enabled));
    });
    section.replaceChildren(
      h('strong', { textContent: m('badgesTitle') }),
      h('span', { className: 'muted', textContent: m(enabled ? 'badgesOn' : 'badgesOff') }),
      toggle,
    );
  };
  void chrome.permissions.contains({ origins }).then(render, () => section.remove());
  return section;
}

function field(name: keyof OfferDraft, label: string, value: string, multiline = false): HTMLLabelElement {
  const input = multiline
    ? h('textarea', { name, value, rows: 4 })
    : h('input', { name, value, type: name === 'url' ? 'url' : 'text', required: name === 'company', spellcheck: false });
  return h('label', {}, h('span', { textContent: label }), input);
}

function renderOffline(): void {
  const input = h('input', { type: 'url', value: base, spellcheck: false });
  input.addEventListener('input', () => input.setCustomValidity(''));
  const retry = h('button', { type: 'submit', className: 'primary', textContent: m('retry') });
  const form = h('form', {}, h('label', {}, h('span', { textContent: m('address') }), input), retry);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const typed = input.value.trim().replace(/\/+$/, '') || DEFAULT_BASE;
    if (!isLocalBase(typed)) {
      input.setCustomValidity(m('localOnly'));
      input.reportValidity();
      return;
    }
    base = typed;
    void chrome.storage.local.set({ base }).then(() => start());
  });
  show(h('p', { className: 'title', textContent: m('offlineTitle') }), h('p', { className: 'muted', textContent: m('offlineText') }), form);
}

function renderPairing(refused: boolean): void {
  const input = h('input', { type: 'password', required: true, spellcheck: false, autocomplete: 'off' });
  const submit = h('button', { type: 'submit', className: 'primary', textContent: m('pair') });
  const form = h('form', {}, h('label', {}, h('span', { textContent: m('pairCode') }), input), submit);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const token = input.value.trim();
    if (token) void chrome.storage.local.set({ token }).then(() => start(true));
  });
  const error = refused && h('p', { className: 'error', textContent: m('pairRefused') });
  if (error) error.setAttribute('role', 'alert');
  show(h('p', { className: 'title', textContent: m('pairTitle') }), h('p', { className: 'muted', textContent: m('pairText') }), error, form);
  input.focus();
}

function renderWarning(box: HTMLElement, matches: Match[]): void {
  const best = matches[0];
  if (!best) {
    box.replaceChildren();
    box.hidden = true;
    return;
  }
  const label = [best.company, best.position].filter(Boolean).join(' · ');
  const open = h('button', { type: 'button', className: 'link', textContent: m('open') });
  open.addEventListener('click', () => openInApp('pipeline', best.id));
  const sameOffer = best.reason !== 'company';
  box.replaceChildren(
    h('strong', { textContent: m(sameOffer ? 'alreadyOffer' : 'alreadyCompany') }),
    h('span', { textContent: `${label} (${best.status})` }),
    open,
    ...(sameOffer && best.canApply ? [appliedButton(best.id, m('applied'))] : []),
  );
  box.hidden = false;
}

function renderForm(draft: OfferDraft, status: Status, readable: boolean): void {
  const warning = h('div', { className: 'warning', hidden: true });
  warning.setAttribute('role', 'status');
  const error = h('p', { className: 'error', hidden: true });
  error.setAttribute('role', 'alert');
  const submit = h('button', { type: 'submit', className: 'primary', textContent: m('add', status.inbox) });
  const form = h(
    'form',
    {},
    field('company', `${m('company')} *`, draft.company),
    field('position', m('position'), draft.position),
    field('location', m('location'), draft.location),
    field('url', m('url'), draft.url),
    field('notes', m('notes'), draft.notes, true),
    warning,
    error,
    submit,
  );
  const value = (name: keyof OfferDraft) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value.trim() ?? '';

  let timer: number | undefined;
  const lookup = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      call<{ matches: Match[] }>('POST', '/lookup', { company: value('company'), position: value('position'), location: value('location'), url: value('url') })
        .then(({ matches }) => renderWarning(warning, matches))
        .catch(() => undefined);
    }, 300);
  };
  form.addEventListener('input', (e) => {
    if (['company', 'position', 'location', 'url'].includes((e.target as HTMLInputElement).name)) lookup();
  });
  lookup();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!value('company')) {
      error.textContent = m('companyRequired');
      error.hidden = false;
      return;
    }
    submit.disabled = true;
    submit.textContent = m('adding');
    const offer = Object.fromEntries(
      Object.entries({ ...draft, company: value('company'), position: value('position'), location: value('location'), url: value('url'), notes: value('notes') })
        .filter(([, v]) => v !== ''),
    );
    call<{ created: { id: string } | null; duplicate: boolean }>('POST', '/offers', { offer })
      .then(({ created }) => renderDone(status, created?.id ?? null))
      .catch((err: unknown) => {
        error.textContent = m('error', err instanceof Error ? err.message : String(err));
        error.hidden = false;
        submit.disabled = false;
        submit.textContent = m('add', status.inbox);
      });
  });

  show(
    !readable && h('p', { className: 'muted', textContent: m('unreadable') }),
    readable && draft.source && h('p', { className: 'muted small', textContent: m('readFrom', draft.source) }),
    answersSection(),
    form,
    badgesSection(),
  );
  (form.elements.namedItem(draft.company ? 'position' : 'company') as HTMLInputElement).focus();
}

function renderDone(status: Status, id: string | null): void {
  const open = h('button', { type: 'button', className: 'primary', textContent: m('openApp') });
  open.addEventListener('click', () => openInApp(id ? 'pipeline' : 'tri', id ?? undefined));
  show(
    h('p', { className: 'title', textContent: id ? m('added', status.inbox) : m('duplicate') }),
    id && h('p', { className: 'muted', textContent: m('addedText') }),
    h('div', { className: 'actions' }, open, id && appliedButton(id, m('alreadyApplied'))),
    badgesSection(),
  );
}

async function start(triedCode = false): Promise<void> {
  show(h('p', { className: 'muted', textContent: m('loading') }));
  const [status, page] = await Promise.all([call<Status>('GET', '/status').catch((error: unknown) => error as Error), readPage()]);
  if (status instanceof AppError && status.status === 401) {
    renderPairing(triedCode);
    return;
  }
  if (status instanceof Error) {
    renderOffline();
    return;
  }
  lang = status.language;
  const empty: OfferDraft = { company: '', position: '', location: '', url: page.url, source: '', workMode: '', salary: '', deadline: '', notes: '' };
  renderForm(page.snapshot ? snapshotToDraft(page.snapshot, lang) : empty, status, page.snapshot !== null);
}

void loadBase().then((stored) => {
  base = stored;
  return start();
});
