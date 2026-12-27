---
type: epic
title: "Départs d’impro et grille de navigation"
parent: initiative-hatcast
covers: []
sources: ["_bmad-output/initiative-hatcast/forge-anecdotes-impro/forge-anecdotes-impro.md"]
companions: []
after: []
okrs: ["OKR-1"]
invariants: ["INV-1","INV-2","INV-3","INV-4"]
refined: true
risk: medium
---

# Départs d’impro et grille de navigation

## Description

Les membres d’une troupe composent des départs de jeu à partir de bribes d’anecdotes. La grille rassemble les accès de la troupe.

## Outcome

Un membre trouve seul le jeu et les joueurs enchaînent les impros au rythme de l’atelier.

## OKRs

| ID | Résultat attendu | Vérification | Story |
| --- | --- | --- | --- |
| OKR-1 | Accès sans aide et enchaînement sans interruption | Observer un membre pendant au moins deux impros | 29.3 |

## Invariants

- **INV-1** — HatCast expose uniquement des bribes courtes validées, sans nom de personne, récit ni lien vers la source.
- **INV-2** — HatCast présente chaque ingrédient une seule fois dans le catalogue et dans une même impro. Les variantes de genre forment un seul rôle, les traits distinctifs restent possibles.
- **INV-3** — HatCast réserve les contraintes aux demandes explicites.
- **INV-4** — HatCast conserve le raccourci personnel Mes stats.

## Requirements

- **E29-REQ-01** — Le catalogue propose neuf types : personnage, relation, lieu, situation, émotion, objet, thème, titre et contrainte.
- **E29-REQ-02** — Quand un membre parcourt un type, HatCast lui permet d’ajouter directement un ingrédient.
- **E29-REQ-03** — Lors d’un tirage, HatCast ajoute le nombre demandé à la sélection existante, sans total imposé.
- **E29-REQ-04** — Pour chaque tirage libre, HatCast choisit à chances égales parmi les types encore disponibles hors contraintes.
- **E29-REQ-05** — Pour chaque type choisi ou tiré, HatCast tire à chances égales parmi ses ingrédients absents de la sélection.
- **E29-REQ-06** — Quand le membre demande une contrainte, HatCast la propose comme les autres types.
- **E29-REQ-07** — Quand le membre retire un ingrédient, HatCast conserve les autres.
- **E29-REQ-08** — Quand le membre remplace un ingrédient, HatCast tire un autre ingrédient du type demandé ou au hasard.
- **E29-REQ-09** — Quand le membre démarre une nouvelle impro, HatCast vide la sélection.
- **E29-REQ-10** — Si les choix disponibles sont épuisés, HatCast signale la limite sans créer de doublon.
- **E29-REQ-11** — Dans les réglages de sa troupe, un administrateur peut activer ou désactiver Départs d’impro.
- **E29-REQ-12** — Si le module est actif, HatCast donne à chaque membre actif de la troupe accès au même catalogue validé.
- **E29-REQ-13** — Si le module est désactivé, HatCast bloque l’accès direct au jeu pour cette troupe.
- **E29-REQ-14** — Si le module est désactivé, HatCast refuse aussi la lecture du catalogue dans ce contexte.
- **E29-REQ-15** — Si un membre sans droit d’administration tente de modifier le réglage, HatCast refuse la modification.
- **E29-REQ-16** — Sur mobile et ordinateur, HatCast ouvre la grille depuis l’emplacement du bouton au logo de troupe.
- **E29-REQ-17** — HatCast garde le menu de la troupe accessible même sans module actif.
- **E29-REQ-18** — Dans le menu de la troupe, HatCast maintient l’accès à l’agenda de saison selon les droits existants.
- **E29-REQ-19** — Dans la grille, HatCast présente les statistiques collectives et le quiz lorsqu’ils sont accessibles.
- **E29-REQ-20** — Dans la grille, HatCast affiche Sondages et Départs d’impro selon les droits et l’activation dans la troupe courante.
- **E29-REQ-21** — Quand le membre change de troupe, HatCast actualise les entrées de la grille.
- **E29-REQ-22 (OKR-1)** — En atelier, le membre trouve Départs d’impro sans aide depuis la navigation membre.
- **E29-REQ-23 (OKR-1)** — En atelier, les joueurs enchaînent plusieurs impros en ajoutant ou remplaçant des ingrédients sans interrompre le jeu.

## Story Coverage Matrix

| Story | Parcours | Exigences | Invariants | Objectif |
| --- | --- | --- | --- | --- |
| 29.1 | Jouer avec le catalogue commun | E29-REQ-01, E29-REQ-02, E29-REQ-03, E29-REQ-04, E29-REQ-05, E29-REQ-06, E29-REQ-07, E29-REQ-08, E29-REQ-09, E29-REQ-10 | INV-1, INV-2, INV-3, INV-4 |  |
| 29.2 | Activer Départs d’impro par troupe | E29-REQ-11, E29-REQ-12, E29-REQ-13, E29-REQ-14, E29-REQ-15 | INV-1, INV-2, INV-3, INV-4 |  |
| 29.3 | Trouver Départs d’impro dans la grille | E29-REQ-16, E29-REQ-17, E29-REQ-18, E29-REQ-19, E29-REQ-20, E29-REQ-21, E29-REQ-22, E29-REQ-23 | INV-1, INV-2, INV-3, INV-4 | OKR-1 |

## Done when

- Un membre compose, adapte puis réinitialise une impro avec les neuf types disponibles.
- Un même compte accède au jeu uniquement dans la troupe qui l’a activé.
- En atelier, l’observation confirme les deux critères de l’objectif OKR-1.

## Boundaries

- Le catalogue initial commun est préparé hors HatCast avec l’IA à partir de toutes les anecdotes. Patrice valide chaque bribe et écarte les éléments reconnaissables. Plusieurs propositions par type sont possibles, y compris des émotions inspirées du récit.
- La première version exclut l’extraction intégrée, l’historique, les contributions des membres, la modération et le partage configurable des catalogues de troupe. Les objectifs et retournements sont écartés pour laisser la suite ouverte.
- Les réglages de désactivation des statistiques collectives et du quiz sont reportés. La fréquentation de l’agenda de saison et sa confusion possible avec Mon agenda seront réévaluées séparément.

## References

- Fiche d’intention — [Départs d’impro](../../forge-anecdotes-impro/forge-anecdotes-impro.md), sections Jouer, Préparer le catalogue et Accéder au module.
- Navigation — [SPEC.md](../../../../SPEC.md), menu de troupe et sondages.

## Notes

- Decision: 2026-12-27 — Ordre validé : éprouver le jeu, contrôler l’accès par troupe, puis exposer le module dans la grille et tester le parcours complet.
- Decision: 2026-12-27 — Le catalogue commun validé suffit au lancement. Les réglages de partage et de modération de la fiche concernent les futures contributions.
- Le nom Départs d’impro reste provisoire.
