---
feature_branch: feat/3-29-consulter-les-statistiques-de-saison-sur-mobile
baseline_commit: 594f97c93ebd7a65042cb16861c92cce491e46b7
---

# Story 3.29 : Consulter les statistiques de saison sur mobile

Status: done

## Story

En tant que membre de la troupe, je veux comparer les participations sur mon téléphone et ouvrir une case pour comprendre la satisfaction des demandes, afin de repérer les situations à examiner.

## Acceptance Criteria

1. Dans Saison → Statistiques, à 480 px et moins, afficher une ligne par membre actif, avec avatar et nom, puis Jeu, Décorum et Bénévolat. Aucun défilement horizontal. Par défaut, trier par satisfaction en jeu croissante, sans dispo en dernier. Les en-têtes permettent de changer le tri et son sens.
2. Sur une seule ligne, placer Par famille, Télécharger si autorisé, puis Filtres. Afficher le périmètre sous cette ligne. Le menu propose aussi Tous rôles confondus, avec le total des activités existant, une seule participation par activité. Garder les filtres membres, spectacles et groupes. Pour une période ou un format, vérifier que les totaux correspondent au périmètre avant affichage.
3. Chaque case affiche uniquement le nombre entier de sélections comptabilisées. La couleur traduit le taux de satisfaction des demandes hors retraits. Seuils provisoires de la maquette sur le taux arrondi existant. Faible sous 30 % en rouge, moyen de 30 à 59 % en ambre, bon dès 60 % en vert. Zéro avec dispo reste visible. Sans base de calcul, afficher un tiret neutre. Aucune légende permanente.
4. Toucher une case ouvre le détail du membre sur la famille choisie. Afficher le taux, son niveau en texte, les participations, dispos et retraits, puis les spectacles pertinents et leur statut. Permettre de changer de famille et de revenir au même tri, aux mêmes filtres et à la même position. Distinguer une disponibilité pour un autre rôle. Ne pas attribuer de statut par rôle sans données fiables.
5. Le téléchargement déclenche directement le CSV de la saison complète, indépendamment des filtres. Reprendre les droits existants des orgas et administrateurs, les erreurs et le menu d’administration. Conserver la grille exhaustive sur ordinateur et les accès aux profils selon les droits.
6. Préserver les états de chargement, les résultats vides, les noms longs, les membres anonymisés et les rôles personnalisés. Vérifier les périmètres différents des spectacles et des activités.

## Acceptance Criteria — Material 3 (UI)

**M3-1. Composants Material** — **Given** l’UI livrée dans le périmètre de la story, **when** un contrôle équivalent existe dans Angular Material, **then** utiliser `{mat-stroked-button | mat-button | mat-form-field | MatDialog | mat-menu | mat-chip | mat-toolbar | …}` (nommer les composants réels dans l’implémentation) — pas de `<button>` / div cliquable custom pour le même rôle. [Source: FRONTEND_UI.md ; UX-DR11]

**M3-2. Tokens & thème** — **Given** les styles SCSS/HTML de la story, **when** couleurs ou fonds sont appliqués, **then** uniquement `var(--mat-sys-*)` et `color-mix(in srgb, var(--mat-sys-…) …)` — pas de couleur hex/rgb en dur sur les features (hors thème global `styles.scss`). Exception pour une surface Advent Quiz : utiliser les tokens isolés Avent selon son contrat visuel, sans modifier le thème global HatCast. [Source: FRONTEND_UI.md]

**M3-3. Mobile & tactile** — **Given** viewport **max-width: 480px** (breakpoint standard HatCast), **when** les contrôles interactifs de la story sont affichés, **then** cibles tactiles **≥ 48×48 dp** (ou **≥ 40×40** si justifié ici ; pour Advent, minimum **44×44** sans exception à 40) ; **si** le libellé texte est masqué, **then** `aria-label` **français** sur chaque contrôle concerné ; pas de chevauchement du chrome (avatar, menu). [Source: NFR-A1 ; FRONTEND_UI.md]

**M3-4. Navigation membre** — **Given** une surface membre (`/agenda`, `/saison/*`, `/membre/*`, hub…), **when** la story ajoute ou modifie la navigation d’espace app, **then** respecter top app bar M3 et **ne pas** introduire de bottom app bar M2 ; rail desktop à **840px** seulement si spec [`ux-hub-a-faire.md`](../planning-artifacts/ux-hub-a-faire.md) ou story l’exige. [Source: ux-hub-a-faire.md]

**M3-5. Revue** — **Given** implémentation terminée, **when** l’agent ou le relecteur valide la story, **then** la checklist § « Checklist M3 HatCast » de [FRONTEND_UI.md](../../docs/v2/technical/FRONTEND_UI.md) est parcourue et les écarts volontaires sont notés dans Dev Notes ou `ISSUES.md`. [Source: AGENTS.md]

## Tasks / Subtasks

- [x] Identifier les compteurs, le calcul existant, les droits et le parcours d’export.
- [x] Adapter season-home, season-view-toolbar et season-statistics. Réutiliser statPercent, annual, activityTotal et les filtres existants.
- [x] Vérifier la disponibilité des données par spectacle et rôle. Compléter le contrat API si nécessaire pour les détails et les filtres, avec contrôle d’accès.
- [x] Tester les seuils, retraits, tris, filtres, retour, droits et export. Vérifier les parcours à 320, 390, 480 et 481 px en clair et sombre, au clavier et au toucher.
- [x] Actualiser la documentation fonctionnelle et UX. Fournir une recette vidéo mobile et vérifier la grille ordinateur.

## Dev Notes

[Maquette interactive](../planning-artifacts/ux-designs/3-29-satisfaction.html) · BUG-281 · Story 3.6 · UX-DR11. Utiliser des boutons Material avec nom accessible comprenant membre, famille, nombre et niveau. Préserver les onglets existants.

Le taux actuel rapporte les sélections au maximum entre les sélections et les dispos moins les retraits. La comparaison à chances égales illustrée dans la maquette reste hors périmètre. Les candidatures historiques au moment de chaque tirage ne sont pas garanties.

## Dev Agent Record

### Completion Notes List

- Démarrage local le 25 décembre 2026. Première tâche de cadrage terminée.

- Recette locale H2 sur une copie pseudonymisée de La Malice 2026–2027. 29 membres, 23 spectacles, 343 réponses, 10 compositions et 2 retraits. Vérification indépendante des 87 compteurs par famille. Les noms et les titres sont fictifs. L’export après filtrage contient les 29 membres.
- Tests ciblés Angular sous Node 22 et Kotlin SeasonStatistics. Contrôle Chromium mobile à 320, 390 et 480 px, grille à 481 et 1024 px. Recette vidéo sur émulation mobile.
- Revue M3. Boutons et menus Material, couleurs du thème, cibles de 48 px, libellés accessibles, navigation existante. Les couleurs de satisfaction utilisent les tokens positifs et d’attente HatCast et le conteneur d’erreur Material. Aucun changement de navigation globale.
