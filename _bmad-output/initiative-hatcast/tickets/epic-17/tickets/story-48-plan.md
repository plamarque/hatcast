---
feature_branch: feat/17-48-portraits-troupe
baseline_revision: 12159fd3b3bc9ec402b8156d2ffd58bb59cc5505
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/17-48-portraits-troupe.json
ticket: "48"
title: "Portraits et liste des personnes de la troupe"
type: feature
status: done
v6_key: "17-48-portraits-troupe"
context: ["ISSUES.md"]
---

# Portraits et liste des personnes de la troupe

- Hub et accessibilité. 47 tests du hub réussis sous Node 22, dont dépliage et réduction. Bouton natif de 56 dp, tokens existants, focus visible et aria-expanded. Dialogues et navigation globale hors périmètre.
- Production. 19 adoptions, dont 15 premières et 4 réadoptions confirmées par les heures des requêtes. Préparer au déploiement les quatre clés du fichier privé .local/avatar-recovery.env. Vérifier la lecture des photos après redémarrage.
- API. 78 tests réussis (ProfileAvatarIntegrationTest, AdventMemberSecurityTest, AdventMemberGameTest), dont refus de récupération après remplacement. Stockage Google Cloud à vérifier sur environnement déployé.
