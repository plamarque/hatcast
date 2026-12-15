---
feature_branch: feat/25-38-reveler-le-palmares-final-de-l-avent
baseline_commit:
---

# Story 25.38 : Révéler le palmarès final de l’Avent

Status: done

## Story

En tant que **joueur du quiz de l’Avent**, je veux recevoir un dernier mot de Foletto le 25 décembre, puis découvrir les palmarès et le podium dans une cinématique le lendemain, afin de revivre les moments marquants du jeu.

## Acceptance Criteria

1. **Le dernier mot de Foletto.** Le 25 décembre, après l’enregistrement des huit associations, Foletto s’adresse au joueur avec le texte ci-dessous. Le rendez-vous annonce les palmarès dès le lendemain. La grille reste jouable jusqu’à minuit pour les autres membres. [Demande produit, story 25.35]
2. **L’ouverture du dernier cadeau.** À partir du 26 décembre à 00 h, heure de Paris, les membres autorisés peuvent découvrir la rétrospective, qu’ils aient joué ou non au quiz du 25. La révélation prioritaire existante s’applique. Avant l’échéance, le parcours membre et les données de l’API gardent privés les palmarès, les réponses et le classement définitif. L’heure de référence est celle du serveur. [Demande produit, story 25.35, AD-1 et AD-4]
3. **La cinématique.** Foletto annonce « C’est l’heure de révéler les gagnants » et conduit un traîneau tiré par des rennes dans le village enneigé. Chaque arrêt dévoile une distinction et la performance associée, avec le portrait réel du lutin lorsqu’il est disponible et une animation générique pour les lauréats dont la saynète n’a pas été préparée. Les saynètes personnalisées pourront être ajoutées après le 26, comme validé par Patrice. Le portrait figure aussi sur le podium si le lauréat y apparaît. En mouvement réduit, présenter directement la pose fixe. [Briefing d’Antoine et décision produit]
4. **Le podium final.** La dernière scène présente le podium du classement général avec les points du quiz du 25 et les rangs partagés. Elle reprend les règles du bilan existant et les mêmes scores que le classement final. Les palmarès restent lisibles sous le podium après la cinématique. [Briefing d’Antoine, story 25.35, EXPERIENCE]

### Texte de Foletto

> Bravo, et merci d’avoir joué avec moi pendant tout l’Avent ! J’espère que ça t’a plu et que tu repars avec plein de nouvelles histoires dans ta tête de Malicieux.
>
> Le Père Noël et moi, on va aller se reposer un peu. On te souhaite un joyeux Noël !
>
> Ah, et une dernière chose… Reviens dès demain pour découvrir le palmarès du quiz de l’Avent !

## Acceptance Criteria — Material 3 (UI)

- **M3-1. Contrôles.** Utiliser les boutons Angular Material pour avancer et accéder directement au bilan. Si la scène est modale, utiliser MatDialog et rétablir le focus à la fermeture.
- **M3-2. Thème.** Appliquer les tokens, typographies et composants isolés de l’Avent. Vérifier l’isolation visuelle sur une page HatCast et sur les éventuels dialogues.
- **M3-3. Mobile et accessibilité.** Vérifier de 320 px à l’ordinateur, avec texte agrandi. Prévoir des cibles d’au moins 44 × 44 px, idéalement 48 × 48, des commandes utilisables au clavier et un focus visible. Les distinctions et le podium restent compréhensibles sous forme textuelle et en mouvement réduit.
- **M3-5. Revue.** Vérifier la [checklist Material 3 et UX-DR11](../../docs/v2/technical/FRONTEND_UI.md), [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md), [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md) et les [tests d’isolation](../test-artifacts/test-design-advent-visual-isolation.md).

### Palmes supplémentaires

- **La plus forte progression.** Récompenser la plus forte augmentation du nombre de bonnes réponses entre les deux moitiés de l’Avent, avec au moins cinq quiz joués dans chaque moitié.
- **Dernière minute.** Récompenser la bonne réponse à un quiz quotidien enregistrée à temps le plus près de minuit, heure de Paris.
- Réserver ces deux distinctions aux joueurs hors podium final pour faire découvrir d’autres lutins. Confirmer les seuils et le traitement des égalités avant le calcul final.

Le 26 décembre, présenter d’abord le résultat personnel du quiz du 25 et les bonnes associations, puis permettre l’accès à la cinématique du classement final. Le résultat existant reste accessible aux personnes ayant joué.

## Tasks / Subtasks

- [x] Valider le storyboard et les distinctions, leur périmètre, les égalités et les données manquantes. (AC 3–4)
- [x] Intégrer le message de Foletto à la grille du 25 et la cinématique au bilan Avent. (AC 1–4, M3-1 à M3-3)
- [x] Réutiliser les règles du jeu membre pour les agrégats, l’ouverture et le classement ; aligner les contrats produit sur le parcours livré. (AC 2–4)
- [x] Exécuter les suites ciblées web et API ; vérifier la bascule à minuit, les égalités et la confidentialité. Patrice a validé la recette locale avec données fictives. La vérification sur téléphone et en préproduction reste à réaliser après livraison. (AC 1–4, M3-1 à M3-5)

Le lecteur de la cinématique utilise une croix de fermeture accessible à la demande de Patrice, en dérogation au bouton texte des dialogues de consultation de la checklist M3.

## Dev Notes

### Product and UX rules

- La cinématique se joue dans HatCast à partir d’écrans, de textes et de portraits. Les trajets et cadrages varient entre les arrêts. Les portraits réels des lauréats utilisent une animation générique ; leurs gestes propres aux anecdotes sont reportés après le 26, selon la décision de Patrice.
- Les portraits et contenus réels suivent la [procédure du catalogue privé](../../docs/v2/technical/AVENT_CATALOGUE.md).

### Dependencies

| Story | Status | Relationship |
|-------|--------|----------------|
| [25.35](25-35-associer-les-sept-lutins-de-noel.md) | done | Confirmation de la grille, fenêtre de jeu et points du quiz du 25. |

### Préparation de l’Avant-première

L’essai autorisé enchaîne le quiz du 25, le message de Foletto, les associations corrigées, le bilan et la simulation provisoire. Les récits complets sont facultatifs et doivent être renseignés dans chaque environnement avant leur consultation. La simulation corrigée a été déposée sous la version privée v2 et son empreinte a été vérifiée. Le 14 décembre, le catalogue contient six récits disponibles sur huit contributions. Les branches Neon de préproduction et de production vérifiées sont à la migration 98 et ne disposent pas encore des tables de Noël. Leur alimentation dépend donc de la livraison des migrations 99 à 103 et des entrées correspondantes ; aucun récit n’y a été écrit.

## Dev Agent Record

### Change Log

- 2026-12-13 — Création de la story à partir du briefing d’Antoine et du parcours validé par Patrice.
- 2026-12-15 — Parcours public et palmarès définitifs, égalités, Foletto et lecteur intégré ; recette locale validée par Patrice. Alimentation des six récits et vérification en préproduction à réaliser lors de la livraison ; aucune donnée distante modifiée ici.
