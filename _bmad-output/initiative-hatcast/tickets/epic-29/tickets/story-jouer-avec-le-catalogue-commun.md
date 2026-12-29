---
id: 1
type: story
title: "Jouer avec le catalogue commun"
parent: epic-29
covers: ["E29-REQ-01","E29-REQ-02","E29-REQ-03","E29-REQ-04","E29-REQ-05","E29-REQ-06","E29-REQ-07","E29-REQ-08","E29-REQ-09","E29-REQ-10"]
okrs: []
invariants: ["INV-1","INV-2","INV-3","INV-4"]
context: ["docs/v2/technical/FRONTEND_UI.md"]
after: []
refined: true
hitl: false
risk: medium
---

# Jouer avec le catalogue commun

## Description

Un membre compose une impro à partir du catalogue validé et adapte son tirage en cours de jeu.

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

## Invariants & Boundaries

- INV-1, INV-2, INV-3, INV-4 — Voir les règles de l’epic.

Le jeu se teste isolément avec un catalogue injecté. La sélection vit en mémoire pour la durée de la partie. Les réglages et droits par troupe relèvent de 29.2, l’entrée dans la grille de 29.3. Valider la maquette avec Patrice avant toute modification de l’interface.

## Acceptance Criteria

1. **Catalogue** — Pour chacun des neuf types, le membre peut parcourir les bribes et en choisir une. Chaque entrée a une identité stable. Les variantes de genre d’un rôle partagent cette identité, les traits distinctifs conservent leur propre entrée. Seules les bribes validées par Patrice peuvent alimenter le catalogue réel. Vérifier la provenance et les neuf listes avant intégration. Utiliser des exemples fictifs pour les tests.
2. **Ajout** — Depuis une sélection vide ou déjà composée, choisir un type ou « Au hasard » et une quantité entière positive. Ajouter les résultats à la suite, y compris plusieurs du même type. Recalculer les possibilités à chaque ajout. En mode libre, choisir uniformément parmi les types encore disponibles hors contraintes, puis uniformément parmi les entrées restantes du type. Une contrainte exige un choix explicite.
3. **Limite** — Si la quantité dépasse le stock disponible, ajouter les entrées restantes et annoncer combien ont été ajoutées et pourquoi le tirage s’arrête. Une entrée déjà choisie est indisponible dans la liste.
4. **Modification** — Retirer une ligne libère son entrée. Remplacer une ligne au hasard ou par type conserve sa position et les autres lignes. Exclure aussi l’entrée remplacée du tirage. Si aucun candidat ne convient, conserver la sélection et expliquer la limite.
5. **Nouvelle impro** — Vider la sélection en une action, rendre toutes les entrées disponibles et rétablir le tirage libre. Vérifier que la combinaison se lit en capture d’écran.

## Verification

- Vérifier les neuf types sur un catalogue de test avec deux variantes de cuisinier et plusieurs émotions. Contrôler que les doublons, les noms et les récits sont absents.
- Avec des types de tailles différentes, contrôler les chances égales par type puis par ingrédient. Tester quatre lieux, deux émotions différentes, une contrainte explicite et l’épuisement du choix.
- Remplacer un élément par type puis au hasard. Retirer un élément et vérifier que les autres restent en place.
- Piloter le hasard en test pour vérifier les intervalles de sélection et la disparition d’un type épuisé. Tester le dernier candidat, un remplacement impossible et le retour d’une entrée retirée.
- Filmer le parcours sur mobile et vérifier le même jeu au clavier sur ordinateur. Consigner les preuves par critère dans le plan lié.

Verify: Choisir un cockpit, tirer trois ingrédients supplémentaires, remplacer un seul élément puis démarrer une impro vide.

## Acceptance Criteria — Material 3 (UI)

- M3-1 et M3-2 (UX-DR11) — Utiliser les boutons, champs, listes et dialogues Angular Material, les tokens de couleur et de typographie HatCast en clair et sombre.
- M3-3 — Vérifier à 320 et 480 px puis sur ordinateur la lisibilité, les cibles de 48 × 48 dp et l’absence de débordement. Nommer les actions par ingrédient en français, vérifier le focus et annoncer les limites aux lecteurs d’écran.
- M3-5 — Contrôler la checklist FRONTEND_UI et consigner les écarts.

## References

- Epic — [Départs d’impro](../epic-29.md), exigences et invariants.
- Interface — [FRONTEND_UI.md](../../../../../docs/v2/technical/FRONTEND_UI.md).
