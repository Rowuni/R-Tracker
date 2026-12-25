import { Copy } from 'lucide-react';
import type { ReactNode } from 'react';
import type { McpLaunch } from '@shared/assistant';
import { claudeCodeCommand, claudeDesktopConfig, codexConfig } from '@/lib/ai-links';
import { copyText } from '@/lib/clipboard';
import { useSetMcpAccess } from '@/lib/queries';
import { useUrlChoice } from '@/hooks/use-url-state';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Kbd, Segmented, Switch } from '../ui/misc';
import { Step, Steps } from '../ui/steps';
import { t, tx } from '@/lib/i18n';

const APPS = ['desktop', 'code', 'codex'] as const;

function Snippet({ code, label }: { code: string; label: string }) {
  return (
    <div className="overflow-hidden rounded-xl bg-subtle">
      <div className="flex items-center justify-between gap-3 px-3 pt-1.5">
        <span className="text-xs text-muted">{label}</span>
        <Button size="sm" variant="ghost" onClick={() => void copyText(code)}><Copy /> {t('Copier')}</Button>
      </div>
      <pre tabIndex={0} className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-fg">{code}</pre>
    </div>
  );
}

const Code = ({ children }: { children: ReactNode }) => <code className="rounded bg-subtle px-1 py-0.5 font-mono text-xs text-fg">{children}</code>;

function DesktopSteps({ mcp }: { mcp: McpLaunch }) {
  return (
    <Steps>
      <Step n={1} title={t('Installez Claude Desktop')}>
        <p>{tx('Téléchargez-le sur {0}, installez-le et connectez-vous avec votre compte Claude (le compte gratuit suffit).', <a href="https://claude.ai/download" target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline">claude.ai/download</a>)}</p>
      </Step>
      <Step n={2} title={t('Ouvrez son fichier de configuration')}>
        <p>{t('Dans Claude : menu Paramètres, puis Développeur, puis Modifier la configuration. Un dossier s’ouvre : ouvrez le fichier claude_desktop_config.json avec le Bloc-notes (clic droit, Ouvrir avec).')}</p>
      </Step>
      <Step n={3} title={t('Collez ce bloc dans le fichier, puis enregistrez')}>
        <Snippet code={claudeDesktopConfig(mcp)} label="claude_desktop_config.json" />
        <p>{t('Si le fichier est vide ou ne contient que { }, remplacez tout son contenu par ce bloc. S’il contient déjà « mcpServers », ajoutez seulement la partie « r-tracker » à l’intérieur, séparée de la précédente par une virgule.')}</p>
        <p>{tx('Enregistrez avec {0}.', <><Kbd>{t('Ctrl')}</Kbd> <Kbd>S</Kbd></>)}</p>
      </Step>
      <Step n={4} title={t('Redémarrez Claude')}>
        <p>{t('Fermer la fenêtre ne suffit pas : quittez Claude complètement (sous Windows, clic droit sur son icône près de l’horloge, puis Quitter), puis rouvrez-le.')}</p>
      </Step>
      <Step n={5} title={t('Essayez')}>
        <p>{t('Dans une nouvelle conversation, demandez « Fais le point sur mes candidatures ». Claude vous demande l’autorisation d’utiliser R-Tracker : acceptez. Il répond avec vos chiffres.')}</p>
      </Step>
    </Steps>
  );
}

function CodeSteps({ mcp, windows }: { mcp: McpLaunch; windows: boolean }) {
  return (
    <Steps>
      <Step n={1} title={t('Ouvrez un terminal')}>
        <p>{windows
          ? t('Touche Windows, tapez « PowerShell », puis Entrée.')
          : t('Ouvrez l’application Terminal.')}</p>
        <p>{tx('Si la commande {0} n’y est pas reconnue, installez d’abord Claude Code en suivant le site d’Anthropic.', <Code>claude</Code>)}</p>
      </Step>
      <Step n={2} title={t('Collez cette commande, puis Entrée')}>
        <Snippet code={claudeCodeCommand(mcp)} label={t('Commande')} />
        <p>{windows ? t('Dans PowerShell, un clic droit colle le texte copié.') : t('Collez avec Cmd+V.')}</p>
      </Step>
      <Step n={3} title={t('Vérifiez')}>
        <p>{tx('Lancez {0}, puis tapez {1} : « r-tracker » doit apparaître comme connecté. Il le reste dans tous vos projets.', <Code>claude</Code>, <Code>/mcp</Code>)}</p>
      </Step>
    </Steps>
  );
}

function CodexSteps({ mcp, windows }: { mcp: McpLaunch; windows: boolean }) {
  return (
    <Steps>
      <Step n={1} title={t('Ouvrez le fichier de configuration de Codex')}>
        <p>{tx('Il s’appelle {0}, dans le dossier {1} de votre dossier personnel ({2}). Créez-le s’il n’existe pas.', <Code>config.toml</Code>, <Code>.codex</Code>, <Code>{windows ? '%USERPROFILE%\\.codex' : '~/.codex'}</Code>)}</p>
      </Step>
      <Step n={2} title={t('Ajoutez ce bloc à la fin du fichier, puis enregistrez')}>
        <Snippet code={codexConfig(mcp)} label="config.toml" />
      </Step>
      <Step n={3} title={t('Relancez Codex et essayez')}>
        <p>{t('Demandez « Fais le point sur mes candidatures » : Codex utilise R-Tracker pour répondre.')}</p>
      </Step>
    </Steps>
  );
}

const EXAMPLES = [
  t('Cherche des offres qui correspondent à mon profil et ajoute-les.'),
  t('Quelles candidatures dois-je relancer cette semaine ? Rédige les messages.'),
  t('J’ai un entretien chez Acme mardi à 14 h, note-le et prépare-moi.'),
];

export function ConnectPanel({ mcp, canWrite }: { mcp: McpLaunch; canWrite: boolean }) {
  const [app, setApp] = useUrlChoice('ia', APPS, 'desktop');
  const access = useSetMcpAccess();
  // Le chemin de la commande révèle le système.
  const windows = mcp.command.includes('\\');
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{t('Facultatif : une IA installée sur cet ordinateur peut lire votre suivi et y ajouter des offres. Demande d’être à l’aise avec l’informatique.')}</p>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="min-w-0 space-y-6 p-5 sm:p-6">
          <div className="space-y-3">
            <h2 className="font-display text-lg font-semibold text-fg">{t('Quelle IA utilisez-vous ?')}</h2>
            <p className="text-sm text-muted">{t('Les sites ChatGPT et Claude, dans le navigateur, ne peuvent pas se connecter.')}</p>
            <Segmented
              label={t('Application d’IA')}
              value={app}
              onChange={setApp}
              options={[
                { value: 'desktop', label: t('Claude Desktop') },
                { value: 'code', label: t('Claude Code') },
                { value: 'codex', label: t('Codex (OpenAI)') },
              ]}
            />
          </div>
          {app === 'desktop' && <DesktopSteps mcp={mcp} />}
          {app === 'code' && <CodeSteps mcp={mcp} windows={windows} />}
          {app === 'codex' && <CodexSteps mcp={mcp} windows={windows} />}
          <p className="text-sm text-muted">{t('Si vous déplacez R-Tracker, revenez copier le nouveau bloc.')}</p>
        </Card>

        <div className="space-y-6 text-sm">
          <section>
            <h3 className="font-semibold text-fg">{t('Ce que vous pourrez demander')}</h3>
            <ul className="mt-2 space-y-2 text-muted">{EXAMPLES.map((e) => <li key={e}>« {e} »</li>)}</ul>
          </section>
          <section>
            <h3 className="font-semibold text-fg">{t('Ce que l’IA peut faire')}</h3>
            <p className="mt-2 text-muted">
              {t('Lire votre suivi et ajouter des offres. Elle ne peut rien supprimer. Ce qu’elle lit, notes et contacts compris, est envoyé à son fournisseur. Gardez la validation de ses actions, surtout si elle consulte aussi le web.')}
            </p>
            <Switch
              className="mt-3"
              checked={canWrite}
              onChange={(write) => access.mutate(write)}
              disabled={access.isPending}
              label={t('Autoriser l’IA connectée à modifier le suivi')}
              description={t('Changer un statut, compléter les notes et l’historique. Une offre piégée pourrait l’en convaincre : laissez désactivé si vous n’en avez pas besoin.')}
            />
          </section>
        </div>
      </div>
    </div>
  );
}
