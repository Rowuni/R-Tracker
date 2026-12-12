import { describe, expect, it } from 'vitest';
import { htmlToText } from './html';

describe('htmlToText', () => {
  it('garde le texte, retire balises, scripts et styles', () => {
    expect(htmlToText('<p>Bonjour</p><script>alert(1)</script><style>p{}</style><p>Léa</p>')).toBe(' Bonjour\n Léa\n');
    expect(htmlToText('<SCRIPT type="x">a</Script >visible')).toBe('visible');
    expect(htmlToText('avant<script>jamais refermé')).toBe('avant');
  });

  it('retire les scripts même après des lettres dont la minuscule est plus longue (İ)', () => {
    expect(htmlToText('İİİİ<script>secret()</script>fin')).toBe('İİİİfin');
    expect(htmlToText('İ<style>x</style>abc')).toBe('İabc');
  });

  it('marque les éléments de liste sur demande', () => {
    expect(htmlToText('<ul><li>Un</li><li class="x">Deux</li></ul>', { bullets: true })).toBe(' \n• Un\n\n• Deux\n ');
  });

  it('décode les entités une seule fois', () => {
    expect(htmlToText('a &amp; b &lt;c&gt; &quot;d&quot; &#39;e&apos; &nbsp;f')).toBe('a & b <c> "d" \'e\' f');
    expect(htmlToText('&#233;t&#xE9;')).toBe('été');
    expect(htmlToText('&#38;lt; &amp;amp;')).toBe('&lt; &amp;');
  });

  it('ignore les codes de caractère impossibles ou invisibles', () => {
    expect(htmlToText('a&#0;b&#xD800;c&#1114112;d')).toBe('abc&#1114112;d');
  });
});
