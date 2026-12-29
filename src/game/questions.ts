import { t } from '@/lib/i18n';

export interface Question {
  ask: string;
  tip: string;
}
/** Le carnet de Mochi : cinq séries de dix. */
export const QUESTIONS: readonly Question[] = [
  { ask: t('Présentez-vous en deux minutes.'), tip: t('Votre formation, une expérience marquante, puis ce que vous cherchez. Finissez sur le poste, pas sur votre enfance.') },
  { ask: t('Pourquoi notre entreprise ?'), tip: t('Citez un fait précis, comme un produit, une équipe ou une actualité. Reliez-le à ce que vous voulez apprendre.') },
  { ask: t('Racontez un projet dont vous êtes fier.'), tip: t('La situation, ce que vous deviez faire, ce que vous avez fait, le résultat. Avec un chiffre si possible.') },
  { ask: t('Quelle est votre plus grande faiblesse ?'), tip: t('Une vraie faiblesse, sans gravité pour le poste, et ce que vous faites déjà pour la compenser.') },
  { ask: t('Parlez d’un désaccord dans une équipe.'), tip: t('Montrez que vous avez écouté, puis comment la décision a été prise. Personne n’a besoin d’avoir tort.') },
  { ask: t('Que feriez-vous de vos trente premiers jours ?'), tip: t('Comprendre, rencontrer l’équipe, livrer une petite chose utile. Demandez ce qui est attendu.') },
  { ask: t('Décrivez une erreur, et ce qu’elle vous a appris.'), tip: t('Une erreur réelle, réparée par vous, et ce que vous faites autrement depuis.') },
  { ask: t('Quelles sont vos prétentions ?'), tip: t('Donnez une fourchette vérifiée avant l’entretien. Pour un stage, demandez la gratification prévue.') },
  { ask: t('Comment apprenez-vous une nouvelle technique ?'), tip: t('Prenez un exemple récent. Dites d’où vous êtes parti, comment vous vous êtes exercé, puis ce que vous en avez fait.') },
  { ask: t('Avez-vous des questions pour nous ?'), tip: t('Toujours oui. Demandez par exemple à quoi ressemble une semaine, et comment on saura que le stage est réussi.') },
  { ask: t('Pourquoi ce poste plutôt qu’un autre ?'), tip: t('Prenez deux missions de l’annonce et dites ce que chacune vous apprendra ou vous permettra de montrer.') },
  { ask: t('Que savez-vous de nous ?'), tip: t('Ce que fait l’entreprise, pour qui, et une nouvelle récente. Trois phrases suffisent.') },
  { ask: t('Quelles sont vos trois principales qualités ?'), tip: t('Trois, pas dix, et une preuve pour chacune. Choisissez celles que l’annonce demande.') },
  { ask: t('Où vous voyez-vous dans cinq ans ?'), tip: t('Une direction, pas un titre. Montrez que ce poste est une étape logique.') },
  { ask: t('Pourquoi avez-vous choisi cette formation ?'), tip: t('Un déclic, ce qu’elle vous a apporté, et ce qui vous manque encore. Reliez-le au poste.') },
  { ask: t('Racontez une situation où vous avez manqué de temps.'), tip: t('Ce que vous avez mis de côté, qui vous avez prévenu, et ce que vous avez livré à la fin.') },
  { ask: t('Comment organisez-vous une journée chargée ?'), tip: t('Décrivez votre vraie méthode, avec sa liste, ses créneaux et ses priorités. Un exemple vaut mieux qu’un outil.') },
  { ask: t('Parlez d’un objectif que vous n’avez pas atteint.'), tip: t('Dites-le simplement, expliquez pourquoi, puis ce que vous avez changé. Pas d’excuse.') },
  { ask: t('Comment réagissez-vous à une critique ?'), tip: t('Un retour précis que l’on vous a fait, ce que vous en avez pensé sur le moment, et ce que vous en avez gardé.') },
  { ask: t('Racontez une fois où vous avez aidé un collègue.'), tip: t('Ce qui le bloquait, ce que vous avez fait, sans vous donner le beau rôle.') },
  { ask: t('Préférez-vous travailler seul ou en équipe ?'), tip: t('Les deux, avec un exemple de chaque. Dites ce que vous faites seul, et quand vous demandez de l’aide.') },
  { ask: t('Expliquez votre dernier projet à quelqu’un qui n’y connaît rien.'), tip: t('À quoi ça sert, puis comment. Une comparaison du quotidien, et aucun sigle.') },
  { ask: t('Quelle a été votre plus grande difficulté technique ?'), tip: t('Le symptôme, vos fausses pistes, la cause, la solution. Les fausses pistes intéressent autant que la fin.') },
  { ask: t('Que faites-vous quand vous êtes bloqué ?'), tip: t('Combien de temps vous cherchez seul, ce que vous essayez, puis à qui vous demandez, et comment.') },
  { ask: t('Comment vérifiez-vous la qualité de votre travail ?'), tip: t('Relecture, tests, avis d’un autre… Dites ce que vous faites avant de rendre, pas après.') },
  { ask: t('Décrivez une décision difficile que vous avez prise.'), tip: t('Les deux options, ce qui comptait le plus, et ce que vous feriez aujourd’hui.') },
  { ask: t('Racontez une initiative que vous avez prise.'), tip: t('Choisissez-en une que personne n’avait demandée. Dites ce que vous aviez remarqué, et ce que cela a changé.') },
  { ask: t('Que feriez-vous si vous n’étiez pas d’accord avec votre responsable ?'), tip: t('Vous le dites, en privé, avec un argument. Puis vous suivez la décision prise.') },
  { ask: t('Comment gérez-vous le stress ?'), tip: t('Ce qui vous stresse vraiment, et votre parade concrète. « Je ne stresse jamais » ne convainc personne.') },
  { ask: t('Qu’est-ce qui vous motive le matin ?'), tip: t('Parlez d’un plaisir du métier, pas d’un avantage. Résoudre, construire, aider ou comprendre, par exemple.') },
  { ask: t('Qu’est-ce que vos collègues diraient de vous ?'), tip: t('Une qualité et un petit défaut, avec leurs mots. Pensez à une phrase que l’on vous a vraiment dite.') },
  { ask: t('Pourquoi devrions-nous vous choisir ?'), tip: t('Trois besoins de l’annonce, trois réponses de votre parcours. Sans vous comparer aux autres.') },
  { ask: t('Avez-vous d’autres pistes en cours ?'), tip: t('Oui, si c’est vrai, sans citer de noms. Dites ce qui vous attire ici en particulier.') },
  { ask: t('Quand pouvez-vous commencer ?'), tip: t('Donnez une date précise et vos contraintes, comme un rythme d’alternance, un préavis ou la durée de la convention.') },
  { ask: t('Êtes-vous prêt à vous déplacer ou à déménager ?'), tip: t('Répondez franchement. Précisez le temps de trajet acceptable, les jours sur place et le délai pour vous installer.') },
  { ask: t('Comment travaillez-vous à distance ?'), tip: t('Comment vous donnez des nouvelles, comment vous vous concentrez, et quand vous préférez vous voir.') },
  { ask: t('Il y a un trou dans votre parcours. Qu’avez-vous fait ?'), tip: t('La vérité en une phrase, puis ce que vous en avez retiré. Inutile de vous justifier longtemps.') },
  { ask: t('Pourquoi quittez-vous votre poste actuel ?'), tip: t('Parlez de ce que vous cherchez, jamais en mal de ceux que vous quittez.') },
  { ask: t('Vous n’avez pas toute l’expérience demandée. Qu’en dites-vous ?'), tip: t('Reconnaissez-le, montrez ce qui s’en approche, et dites comment vous comblerez le reste.') },
  { ask: t('Quel outil maîtrisez-vous le mieux ?'), tip: t('Un seul, ce que vous avez fait avec, et une limite que vous lui connaissez.') },
  { ask: t('Racontez une présentation que vous avez faite.'), tip: t('À qui, pour décider quoi, et ce qui a été difficile. Dites ce que vous avez appris du public.') },
  { ask: t('Comment expliquez-vous une mauvaise nouvelle à un client ?'), tip: t('Tôt, simplement, avec une solution ou un délai. Donnez un exemple, même d’un projet d’école.') },
  { ask: t('Deux urgences arrivent en même temps. Que faites-vous ?'), tip: t('Vous demandez laquelle bloque le plus de monde, vous le dites aux deux, et vous commencez.') },
  { ask: t('Qu’avez-vous appris récemment ?'), tip: t('Quelque chose de cette semaine ou de ce mois, et pourquoi cela vous a plu.') },
  { ask: t('Que lisez-vous ou suivez-vous sur votre métier ?'), tip: t('Une ou deux sources que vous consultez vraiment, et une idée que vous y avez prise.') },
  { ask: t('Que faites-vous en dehors du travail ?'), tip: t('Une passion racontée avec envie vaut mieux qu’une liste. Dites ce qu’elle vous apporte.') },
  { ask: t('Qu’est-ce qui fait un bon responsable, pour vous ?'), tip: t('Deux choses dont vous avez besoin pour bien travailler, et comment vous le lui rendez.') },
  { ask: t('De quoi êtes-vous le moins fier dans un projet passé ?'), tip: t('Donnez un détail réel, comme un test oublié ou une réunion ratée. Ajoutez ce que vous vérifiez maintenant.') },
  { ask: t('Que changeriez-vous dans notre produit ?'), tip: t('Une remarque d’utilisateur, polie et précise, puis une idée simple pour l’améliorer.') },
  { ask: t('Y a-t-il une chose que vous auriez aimé que l’on vous demande ?'), tip: t('Gardez une réussite en réserve pour cette question. C’est le moment de la raconter.') },
];

/** Questions d'une série. */
export const SERIES = 10;
/** XP d'une série terminée. */
export const SERIES_XP = 20;

/** Tire une série au hasard : aucune question ne revient tant que le paquet n'est pas épuisé. */
export function deal(left: readonly number[], random: () => number = Math.random): { series: number[]; left: number[] } {
  const pack = left.length >= SERIES ? [...left] : QUESTIONS.map((_, i) => i);
  // Mélange de Fisher-Yates : un tri au hasard favoriserait l'ordre d'origine.
  for (let i = pack.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pack[i], pack[j]] = [pack[j], pack[i]];
  }
  return { series: pack.slice(0, SERIES), left: pack.slice(SERIES) };
}
