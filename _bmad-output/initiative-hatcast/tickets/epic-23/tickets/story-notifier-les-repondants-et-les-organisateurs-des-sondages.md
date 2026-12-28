---
id: 28
type: story
title: "Notifier les répondants et les organisateurs des sondages"
parent: epic-23
after: [25]
refined: true
hitl: false
---

# Notifier les répondants et les organisateurs des sondages

## Description

Prévoir des notifications pour les répondants et les organisateurs, avec des relances pour les personnes qui n’ont pas encore répondu.

## Requirements

1. À la publication et à chaque réouverture, inviter les membres actifs sans réponse, sauf l’auteur de l’action. Conserver les votes et repartir de l’instant de réouverture. Le lien ouvre le sondage de l’association.
2. Relancer automatiquement à +24 h, +48 h, +72 h puis toutes les 24 h tant que le sondage reste ouvert avec échéance. Sans échéance, limiter aux trois premiers créneaux. Calculer en heures écoulées, même au changement d’heure. Un seul envoi par compte et créneau, sans rafale de rattrapage.
3. Sur la fiche ouverte, les administrateurs peuvent relancer manuellement comme pour les dispos, avec confirmation et bilan des envois. Inclure l’auteur parmi les personnes sans réponse pour les deux modes. Une relance manuelle ne décale pas le calendrier automatique.
4. Revérifier les droits, le module, l’ouverture et l’absence de réponse avant envoi. Un vote arrête les rappels, son effacement rend éligible aux prochains créneaux. Suspendre les envois pendant la désactivation. Isoler les associations et préserver les sondages liés aux événements.
5. Prévenir l’auteur initial et les administrateurs actifs, une fois par compte et par période d’ouverture, dès que tous les membres actifs ont répondu, puis à la clôture manuelle ou par échéance. Réévaluer à la réouverture avec les votes conservés. Un retrait puis un nouveau vote ne répète pas le premier bilan. Lien direct vers les résultats, sans détail des votes dans le message.
6. Réutiliser les canaux et préférences HatCast. Trois réglages distincts par canal pour invitations et relances manuelles, relances automatiques et bilans organisateurs. Vérifier les désactivations, les liens, la concurrence et les reprises du traitement.
7. M3-1 à M3-5, UX-DR11. Réutiliser boutons, dialogue et contrôles Material des préférences, tokens du thème, cibles de 48 dp, noms accessibles et focus clavier. Vérifier mobile, ordinateur, clair et sombre. Navigation globale hors périmètre. Documenter la checklist FRONTEND_UI.md.

## References

- parent — _bmad-output/initiative-hatcast/tickets/epic-23/epic-23.md
