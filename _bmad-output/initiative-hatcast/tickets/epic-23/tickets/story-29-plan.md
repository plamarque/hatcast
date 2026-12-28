---
feature_branch: feat/23-29-unifier-les-agendas
baseline_revision: 64dcb720b9bc9912b6e6c971d79c3f85697df5c3
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/23-29-unifier-les-agendas.json
ticket: "29"
type: feature
status: done
---

## Unifier les agendas — 23.29

### Vérifications par critère

1. **Mon agenda** — À venir et Passés utilisent la même liste et le même calendrier. Les événements continus sont classés selon leur dernier jour à Paris. Passés ouvre la période sur le dernier événement, sans commande de participation. Les filtres par événement et participant sont accessibles dès qu’une saison est déterminée. Les tests de `user-agenda.spec.ts` couvrent les dates, la pagination, les sondages et la sélection de troupe et de saison. La recette filmée sélectionne Angie dans Les Improbots.
2. **Accès** — Le calendrier borné inclut les saisons accessibles aux membres actifs, y compris les orgas sans participation. La requête des événements conserve les restrictions sur les brouillons, les invitations et les troupes externes. Le flux personnel à venir conserve son périmètre de participation. `UserAgendaIntegrationTest` (24 tests) et les scénarios 3.25 couvrent les rôles, les événements hors périmètre et les invitations limitées. Les invités à la saison voient les événements à venir. Les invités à un événement peuvent consulter les événements passés autorisés.
3. **Statistiques collectives** — La grille Applications ouvre `/statistiques/:troupeSlug/:seasonSlug`. Les tests de `season-home.spec.ts` et `season-view-toolbar.spec.ts` couvrent la consultation, les filtres et l’export selon les droits. Les vidéos montrent le sélecteur de saison et la barre de navigation.
4. **Ma troupe** — L’administration de la saison sélectionnée réutilise les permissions du tableau de bord. Le menu présente les actions autorisées pour la saison, les créations et le journal. `troupe-hub.spec.ts` vérifie les accès. Les vidéos montrent les sept actions du compte orga local.
5. **Navigation** — Les anciennes URL de saison aboutissent à Mon agenda avec le périmètre demandé ou aux statistiques. `season-redirect.spec.ts` vérifie les redirections selon le mode d’accès. Les scénarios E1 et 3.25 couvrent la grille, le menu de troupe, les liens depuis Ma troupe et la fiche invitée. Le retour depuis une fiche passée a été vérifié sur les deux formats.
6. **Recette et documentation** — SPEC.md décrit le comportement. Les deux vidéos Chromium sont réalisées sur la pile H2 locale aux formats 390 × 844 et 1280 × 800. Aucun débordement horizontal du document ni erreur JavaScript sur les parcours enregistrés. La validation visuelle par Patrice reste à faire.

### Contrôles

- Angular, Node 22, neuf suites ciblées, 198 tests réussis.
- API Spring, `./gradlew test --tests com.hatcast.api.agenda.UserAgendaIntegrationTest`, 24 tests réussis.
- Playwright isolé, `PLAYWRIGHT_REUSE_SERVERS=0 ./scripts/run_e2e.sh -- --project=e1-mobile-member --project=chromium-3-25 --workers=1 'member-troupe-nav|member-agenda|member-troupe-hub|recette-3-25'`, 32 tests réussis avec la préparation du compte.
- `python3 scripts/v2/story-checks.py` réussi, compilation Angular de production avec avertissements de budget CSS. L’inventaire signale cinq tests supplémentaires des stories 23.24, 23.25 et 23.27. Les identifiants historiques des scénarios adaptés sont conservés. La référence approuvée reste à valider séparément.
- `git diff --check` réussi.

### Acceptance Criteria — Material 3 (UI)

Référence [FRONTEND_UI.md](../../../../../docs/v2/technical/FRONTEND_UI.md), UX-DR11.

- M3-1 — Sélecteur de période Material, menu d’administration et sélecteurs partagés.
- M3-2 — Thème et typographie de l’application. Les états des cartes sont ceux du composant partagé.
- M3-3 — Contrôles de période de 48 px, libellés accessibles, vérification mobile et ordinateur. Les tests visuels ont permis de corriger la position initiale de l’historique et le sélecteur de saison.
- M3-4 — Barre mobile et rail ordinateur vérifiés sur les deux pages. Les tests de navigation couvrent la fermeture au clavier et le retour du focus.
- M3-5 — Revue de la checklist effectuée. Les vidéos montrent le parcours et permettent de juger les contrastes. Les contrôles automatisés ne constituent pas une mesure exhaustive du contraste ou une recette sur téléphone physique.

## Validation et revue du périmètre

Patrice valide la recette mobile et ordinateur le 28 décembre 2026. La pile locale dédiée a été arrêtée. Les changements couvrent les six critères du ticket. Le calendrier inclut les saisons accessibles à un membre actif sans participation personnelle. Le filtre Saison reste utile pour isoler les événements des échéances autonomes.

- 29.3 — La référence à la grille de 29.4 se lit avec la décision 23.29 qui remplace E29-REQ-18. Départs d’impro s’ajoute à la grille existante. Le menu de troupe mène à Ma troupe et la grille donne accès aux statistiques selon les droits. Mon agenda reste dans la navigation membre.
- 26.2 — Les anniversaires s’ajoutent à la timeline selon la plage et les filtres de Mon agenda. Vérifier les deux périodes et conserver les points neutres.
- 23.28 — Les relances de sondages réutilisent les échéances autonomes. Le lien de retour vers Mon agenda conserve le contexte de consultation.
