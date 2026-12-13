---
feature_branch: feat/25-38-reveler-le-palmares-final-de-l-avent
baseline_commit:
---

# Story 25.38 : Révéler le palmarès final de l’Avent

Status: backlog

## Story

En tant que **joueur du quiz de l’Avent**, je veux recevoir un dernier mot de Foletto le 25 décembre, puis découvrir les palmarès et le podium dans une cinématique le lendemain, afin de revivre les moments marquants du jeu.

## Acceptance Criteria

1. **Le dernier mot de Foletto.** Le 25 décembre, après l’enregistrement des sept associations, Foletto s’adresse au joueur avec le texte ci-dessous. Le rendez-vous annonce les palmarès dès le lendemain. La grille reste jouable jusqu’à minuit pour les autres membres. [Demande produit, story 25.35]
2. **L’ouverture du dernier cadeau.** À partir du 26 décembre à 00 h, heure de Paris, les membres autorisés peuvent découvrir la rétrospective, qu’ils aient joué ou non au quiz du 25. La révélation prioritaire existante s’applique. Avant l’échéance, le parcours membre et les données de l’API gardent privés les palmarès, les réponses et le classement définitif. L’heure de référence est celle du serveur. [Demande produit, story 25.35, AD-1 et AD-4]
3. **La cinématique.** Foletto annonce « C’est l’heure de révéler les gagnants » et conduit un traîneau tiré par des rennes dans le village enneigé. Chaque arrêt présente une courte saynète inspirée d’une anecdote du lauréat, puis dévoile la distinction et la performance associée, avec le portrait du lutin de chaque lauréat lorsqu’il est disponible. Son lutin célèbre le prix et tient sa pose pendant une à deux secondes. On retrouve son portrait sur le podium s’il y figure. En mouvement réduit, présenter directement la pose fixe. Les pistes du briefing sont l’anecdote la moins trouvée, la plus trouvée et le plus grand nombre de bonnes réponses. Valider leur définition et leur ordre avant l’implémentation. [Briefing d’Antoine]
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

- **Le déclic.** Récompenser la plus forte progression du taux de bonnes réponses entre les deux moitiés de l’Avent. Le seuil proposé est de cinq quiz joués dans chaque moitié.
- **Dernière minute.** Récompenser la bonne réponse à un quiz quotidien enregistrée à temps le plus près de minuit, heure de Paris.
- Réserver ces deux distinctions aux joueurs hors podium final pour faire découvrir d’autres lutins. Confirmer les seuils et le traitement des égalités avant le calcul final.

## Tasks / Subtasks

- [ ] Valider le storyboard et la liste des distinctions avec leurs règles de calcul, leur périmètre, le traitement des égalités et des données manquantes. (AC 3–4)
- [ ] Intégrer le message de Foletto après confirmation dans [la grille du 25](../../apps/web/src/app/pages/advent-test/advent-christmas-matching.ts) et ajouter la cinématique au bilan de [la page Avent](../../apps/web/src/app/pages/advent-test/advent-test.ts). (AC 1–4, M3-1 à M3-3)
- [ ] Réutiliser les règles du [jeu membre](../../services/api/src/main/kotlin/com/hatcast/api/advent/AdventMemberGame.kt) pour les agrégats, l’ouverture et le classement. Aligner les contrats produit et UX sur le parcours livré. (AC 2–4)
- [ ] Exécuter les suites ciblées avec `npm run test` sous `apps/web` et `./gradlew test` sous `services/api`. Vérifier la bascule à minuit à Paris, la confidentialité, l’accès sans participation le 25, les égalités, le parcours mobile et le mouvement réduit avec des données fictives. (AC 1–4, M3-1 à M3-5)

## Dev Notes

### Product and UX rules

- La cinématique se joue dans HatCast à partir d’écrans, de textes et de portraits. Pour chaque arrêt, le portrait, le lieu, le récit, le geste et la performance s’adaptent à l’anecdote du lauréat. Varier le cadrage, le sens d’arrivée et le mouvement entre les lieux. Le traîneau ralentit et marque une pause à chaque arrêt. Donner à chaque saynète une action, des accessoires et un rythme propres au récit. La maquette illustre ce principe avec des lutins et des résultats fictifs.
- Les portraits et contenus réels suivent la [procédure du catalogue privé](../../docs/v2/technical/AVENT_CATALOGUE.md).

### Dependencies

| Story | Status | Relationship |
|-------|--------|----------------|
| [25.35](25-35-associer-les-sept-lutins-de-noel.md) | done | Confirmation de la grille, fenêtre de jeu et points du quiz du 25. |

## Dev Agent Record

### Change Log

- 2026-12-13 — Création de la story à partir du briefing d’Antoine et du parcours validé par Patrice.
