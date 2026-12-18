---
feature_branch: codex/23-6a-evenements-spectacles
baseline_commit: 8ccafb684da544ea11bab52459677d985bde9961
---

# Story 23.6a : Préserver l’équité des spectacles dans l’agenda

Status: done

En tant que membre, je veux que les activités associatives préservent les chances et statistiques des spectacles, afin de retrouver un agenda commun sans modifier l’équité des sélections.

**Références :** CAP-3, CAP-10, AD-7, AD-8, AD-13 à AD-16, Correct Course A2 et B2, UX-DR11. **Prérequis :** 23.10 pour les données d’événement nécessaires ; cette story précède l’exposition des événements hors spectacle en 23.11.

**Critères d’acceptation :**

1. **Étant donné** un événement de saison, **lorsque** sa nature et son mode sont résolus, **alors** une règle serveur commune autorise le tirage uniquement pour un spectacle en mode sélection avec tirage activé. Les événements historiques conservent leur comportement et leurs données après transition compatible.
2. **Étant donné** un événement hors spectacle, **lorsqu’une** requête de tirage ou de simulation est soumise, **alors** le serveur la refuse, y compris si le défaut du groupe active le tirage.
3. **Étant donné** un événement dont le tirage est désactivé, **lorsque** ses parcours sont consultés, **alors** les commandes, formules, explications et données de chance ne sont pas exposées, y compris dans les choix manuels, réponses et nouveaux snapshots. Les actions manuelles applicables et les couleurs de participation restent disponibles.
4. **Étant donné** une saison de spectacles de référence, **lorsqu’un** stage et un entraînement sont ajoutés, **alors** les probabilités, prédécesseurs, avertissements de rejeu et statistiques des spectacles restent identiques dans les vues et exports. Une sélection manuelle validée hors spectacle reste exclue de ces calculs. Les rapports généraux par rôle conservent leur périmètre propre.
5. **Étant donné** un spectacle avec tirage activé, **lorsqu’un** tirage ou une simulation est exécuté, **alors** tous les rôles offerts restent éligibles et les règles, résultats historiques et snapshots de chances sont préservés.
6. **Étant donné** la transition des événements historiques et des clients, **lorsqu’elle** est préparée, **alors** la correspondance, les vérifications, la compatibilité des lecteurs et le retour arrière sont documentés avant toute opération réelle.

La règle partagée est livrable sans l’éditeur de priorité ni les réglages de groupe de 23.6. Les scénarios de stage et de sélection validée peuvent utiliser des données de recette avant l’ouverture des parcours correspondants.

## Acceptance Criteria — Material 3 (UI)

- **M3-1 :** conserver les boutons Material, MatDialog et les composants partagés Équipe/Dispos ; les badges sans chances sont non interactifs et décrivent l’état de participation.
- **M3-2 :** réutiliser les tokens Material et les couleurs sémantiques de participation ; aucun nouveau thème.
- **M3-3 :** vérifier l’absence de débordement à 390 px, les contrôles clavier et les pistes d’action manuelle ; aucun nouveau contrôle tactile.
- **M3-4 :** non applicable (aucun changement de navigation globale ou de barre d’onglets).
- **M3-5 :** revue de la checklist `docs/v2/technical/FRONTEND_UI.md` et des tests de sélection, de visibilité des chances et d’accessibilité.


## Tasks / Subtasks

- [x] Définir la transition additive et la règle effective d’éligibilité au tirage.
- [x] Protéger tirage, simulation, données de chance et snapshots sans tirage.
- [x] Isoler spectacles dans les historiques, prédécesseurs, avertissements et statistiques, sans modifier les rapports généraux par rôle.
- [x] Adapter les parcours UI et vérifier la checklist Material 3, clavier et mobile.
- [x] Documenter correspondance historique, compatibilité des lecteurs et rollback.
- [x] Tester les régressions avant/après ajout de stage et entraînement, y compris sélection manuelle validée.

## Dev Notes

- Prérequis 23.10 : dates présentes, nature et mode absents de EventEntity à la base de cette story.
- Contrats : `_bmad-output/specs/spec-association-groups/SPEC.md`, architecture association-groups AD-7, AD-8, AD-13 à AD-16 ; `docs/v2/technical/FRONTEND_UI.md`.
- Éviter toute opération réelle sur les données. Préserver les lecteurs et anciens clients durant la transition.
- Les rapports généraux par rôle gardent leur périmètre ; les statistiques de spectacles et l’équité excluent les événements hors spectacle.

### Transition et retour arrière

- V108 ajoute les trois colonnes non nulles avec les valeurs historiques `SHOW`, `SELECTION`, `true`. Les formats, y compris `survey` et `deplacement`, leurs catégories et données restent identiques. Les événements historiques conservent le défaut stocké `SELECTION`. Pour un ancien sondage sans besoin de rôle, le mode effectif est résolu en `AVAILABILITY` à la lecture, tout en conservant son périmètre statistique historique. Un ancien serveur qui ajoute des rôles ou change le format préserve ainsi les comportements historiques. Les futurs modes explicites restent indépendants du type.
- Les anciens lecteurs ignorent les colonnes supplémentaires et les anciens écrivains préservent les valeurs (mises à jour colonne par colonne). Les créations anciennes prennent les valeurs par défaut.
- Ne pas introduire d’événements hors spectacle, de modes explicites ou de spectacles sans tirage tant que la version précédente du serveur ou du client peut encore être utilisée. Vérifier la version PWA effectivement chargée sur les clients et les anciens écrivains avant ouverture. Vérifier avant ouverture les nombres par format/nature/mode, les affectations et snapshots, ainsi que l'égalité des calculs de référence. Pour rollback avant ouverture, conserver les colonnes additives et revenir au binaire précédent ; après ouverture, maintenir les protections de lecture et écriture jusqu'à ce que le rollback préserve le nouvel état. Aucune opération réelle effectuée.


## Vérification

- API : V108 appliquée sur les bases H2 de test ; matrice nature/mode/règle effective, archivage et sélection historique, refus du tirage et des aperçus de chances, choix manuel sans données de chance ni snapshots, compatibilité de modification et audit. Tests ciblés de composition, disponibilités, statistiques, catégories, prédécesseurs et rejeu : 162 tests réussis, avec relances ciblées de l’audit et du rapport général par rôle réussies.
- Régression : comparaison structurale des réponses spectacles avant/après stage et entraînement avec sélection validée. Les deux prédécesseurs et l’avertissement de rejeu restent identiques. Le rapport général par rôle comptabilise la sélection hors spectacle ; l’export CSV lit les mêmes données de statistiques spectacles (tests de l’export réussis).
- Web : 189 tests ciblés Équipe, Dispos, partage et explications ; 16 tests statistiques/export et messages (recouvrement de suites). Compilation Angular et tests Playwright réussis. Le premier scénario Playwright utilisait une projection d’activité émulée. Après revue, le scénario utilise un événement réellement enregistré dans la base E2E, avec viewport 390 × 844, sélection au clavier et sauvegarde manuelle ; voir la recette de revue ci-dessous.
- Revue M3 : composants Material et tokens sémantiques existants, badge de participation non interactif avec libellé visible, aucun nouveau contrôle tactile ni changement de chrome ; contrôles clavier et absence de débordement horizontal confirmés en navigateur émulé. Pas de recette physique sur téléphone.
- Les opérations V108 réelles et l’ouverture de la création d’activités restent à effectuer selon le cycle de release et les stories suivantes. La migration locale de test ne constitue pas une migration Neon. Aucun push ni déploiement.


## Revue de code (19 décembre 2026)

- Quatre lectures indépendantes : migration/compatibilité, cas limites, couverture de vérification, critères d’acceptation. Correction du mode historique des sondages, fermeture des aperçus résiduels et suppression des instructions de tirage dans les compositions manuelles. Les mises à jour optimistes de disponibilité préservent les affectations publiées et leur statut ; la restauration préserve la provenance des spectacles éligibles et n’enregistre aucune chance lorsque le tirage est désactivé. Les réponses 409 sont documentées pour les lecteurs de formule et d’aperçu.
- Cas de recette ajoutés : V108 sur une ligne historique suivie d’une écriture de l’ancien serveur, restauration sans tirage, refus de la politique effective, demandes de rôle non satisfaites en mode opérationnel et rétrospectif, conservation des badges et instructions UI, fermeture d’un aperçu obsolète. La recette Playwright utilise désormais la vraie règle API dans la base E2E, sans interception de réponse.
- Le script historique de reconstruction de chances est limité au dernier schéma V90 ; il refuse V108 avant toute lecture de données, donc pas de correction nécessaire pour cette story. Les futurs rôles personnalisés relèvent des stories 23.3a/23.3 ; les rôles actuellement offerts restent éligibles. L’ouverture des modes informatif et disponibilité simple en 23.11/23.12 devra appliquer également la règle de non-affectation de ces modes et ses tests ; ces modes associatifs ne sont pas exposés par cette story.

- Validation après revue : 99 tests API ciblés, 173 tests front ciblés puis 31 tests du sondage (recouvrement), tous réussis. Le scénario Playwright `e2e/e1/story-23-6a.desktop.spec.ts` utilise réellement les endpoints, compare un spectacle et une activité avec tirage refusé, affecte un candidat puis consulte le sondage sans chances. Deux tests Playwright réussis (connexion de recette comprise). Vidéo portrait enregistrée. Aucune opération distante.
- Anomalies inscrites dans `ISSUES.md` : BUG-198 et BUG-199 corrigés ; BUG-197 préexistant différé (recherche de la chance lors d’une restauration avec identité invitée devenue identité de saison). Validation de Patrice reçue le 19 décembre 2026 ; clôture locale autorisée.

### Clôture locale

- Validation utilisateur après revue et démonstration vidéo reçue le 19 décembre 2026. Vérifications ciblées API, Angular et Playwright réussies ; aucune anomalie bloquante de la story. Intégration locale autorisée dans `v2`, sans livraison distante.
