---
status: backlog
updated: 2026-12-20
inputDocuments:
  - ../briefs/brief-hatcast-birthdays-2026-12-20/brief.md
  - ../prds/prd-hatcast-birthdays-2026-12-20/prd.md
  - ../ux-designs/ux-hatcast-birthdays-2026-12-20/DESIGN.md
  - ../ux-designs/ux-hatcast-birthdays-2026-12-20/EXPERIENCE.md
  - ../architecture/architecture-hatcast-birthdays-2026-12-20/ARCHITECTURE-SPINE.md
---

# HatCast · Les anniversaires de la troupe

[Brief](../briefs/brief-hatcast-birthdays-2026-12-20/brief.md) · [PRD](../prds/prd-hatcast-birthdays-2026-12-20/prd.md) · [Parcours](../ux-designs/ux-hatcast-birthdays-2026-12-20/EXPERIENCE.md) · [Identité](../ux-designs/ux-hatcast-birthdays-2026-12-20/DESIGN.md) · [Architecture](../architecture/architecture-hatcast-birthdays-2026-12-20/ARCHITECTURE-SPINE.md) · [Ordre de livraison](../../../PLAN.md#anniversaires)

## Epic 26: Offrir une création improvisée pour chaque anniversaire

En quelques secondes, chaque membre peut donner une idée à la troupe. À 20 h, la personne fêtée tient le premier rôle dans une création que tous les membres autorisés peuvent découvrir, emporter et rejouer. WhatsApp reste indépendant. Les personnages sont fictifs. L’assistant s’efface dès que la scène commence.

### Couverture des exigences

| PRD | Stories | Décisions |
|---|---|---|
| FR1 · Partage volontaire | 26.1, 26.5 | AD-1 |
| FR2 · Agenda | 26.2 | AD-1 |
| FR3 · Attention, loge et invitation | 26.3, 26.4 | AD-2, AD-7 |
| FR4 · Tirage et questions | 26.5, 26.12, 26.14 | AD-2, AD-4 |
| FR5 · Contributions | 26.6 | AD-2 |
| FR6 · Composition et secours | 26.7, 26.9, 26.13 | AD-3, AD-4 |
| FR7 · Première | 26.7, 26.10 | AD-3, AD-7 |
| FR8 · Auteurs | 26.8 | AD-6 |
| FR9 · Film et texte | 26.9, 26.10 | AD-6 |
| FR10 · Dépenses | 26.11–26.13 | AD-5 |
| FR11 · Confidentialité et retrait | 26.1, 26.3, 26.6–26.10, 26.13 | AD-1 à AD-7 |
| FR12 · Variété | 26.5, 26.14, 26.15 | AD-4 |

### Acceptance Criteria — Material 3 (UI)

Critères communs à chaque story UI, adaptés du [modèle](../../implementation-artifacts/story-template.md) et de [FRONTEND_UI](../../../docs/v2/technical/FRONTEND_UI.md). Les fiches de développement seront créées depuis le modèle au démarrage de chaque story.

- M3-1. Privilégier les composants Angular Material pour formulaires, boutons et dialogues. Fournir nom accessible français, ordre de focus, retour au déclencheur et erreurs annoncées.
- M3-2. Employer les tokens de thème, vérifier clair/sombre et contraste. Isoler la direction artistique dans le cadeau. Aucun changement de thème global.
- M3-3. Vérifier à 360 et 480 px les cibles de 48 × 48 dp, le zoom, le clavier et l’absence de chevauchement. Le texte reste utilisable sans son ni mouvement.
- M3-4. Conserver la navigation membre et la barre supérieure existantes. Aucune nouvelle barre basse. Tester le retour à la position précédente.
- Toute story vérifie les refus côté serveur avec deux groupes fictifs. Pas de contenus personnels dans les traces. Pour toute évolution du comportement, mettre à jour les documents normatifs concernés lors de son implémentation.

### Story 26.1: Choisir de partager son anniversaire

En tant que membre, je veux choisir ma visibilité par groupe pour rester maître de mon anniversaire. **FR1, FR11 · M3 commun.**

1. Sans accord, aucune date ne sort du profil. En saisissant jour et mois, je peux autoriser la date seule ou la fête dans A et rester invisible dans B. Aucune année, aucun âge ni import.
2. Avant validation, je vois qui pourra regarder et télécharger. Une date impossible est refusée. Le 29 février est accepté et suit la proposition de recette ci-dessous.
3. Quand je retire le partage ou quitte le groupe, les lectures et traitements futurs concernés sont refusés, y compris via un ancien lien. Le choix reste indépendant dans les autres groupes.

### Story 26.2: Retrouver un anniversaire dans Mon agenda

En tant que membre, je veux repérer les anniversaires partagés sans alourdir la grille. **FR2 · M3 commun.**

1. À plage et filtres identiques, seuls les anniversaires visibles figurent dans la timeline, avec prénom et groupe, sans heure ni action de disponibilité. La grille de 23.20 garde ses points neutres.
2. Deux anniversaires et un atelier le même jour restent distincts. Changer de mois, replier puis revenir conserve filtre et position sans doublon.
3. Le retrait supprime aussi le repère correspondant. Aucun événement de saison, export public, tirage ou statistique de spectacle n’est créé.

### Story 26.3: Recevoir une attention et ouvrir sa loge

En tant que personne fêtée, je veux recevoir un signe du groupe dès le matin et lire mes mots en privé. **FR3, FR11 · M3 commun.**

1. Le jour venu, même sans réponse, une attention du chapeau existe sans promesse de participation, jauge ni noms. La date seule ne déclenche aucune surprise.
2. Un membre peut réagir en un geste ou envoyer un mot signé sans jouer. Seul le destinataire peut consulter sa loge, y compris après 20 h. Les autres membres et organisateurs ne lisent pas les messages.
3. Une nouvelle tentative réseau ne double pas le mot. Vérifier que les notes sont absentes des données collectives, exports, notifications et entrées IA.

### Story 26.4: Participer sans relance

En tant que membre occupé, je veux pouvoir passer mon tour ou être prévenu discrètement. **FR3 · M3 commun.**

1. Sans notification activée, l’accueil suffit. Passer masque la sollicitation pour cette occasion et le détail reste accessible. N’afficher aucune demande secrète au destinataire.
2. Avec accord, envoyer au plus une invitation discrète par jour et par membre, même pour deux fêtes, sans contenu de contribution ni identité sur écran verrouillé. Vérifier les droits juste avant envoi.
3. Un redémarrage ne relance personne. Aucun envoi réel en test, aucune interaction WhatsApp, aucun rappel de non-participation.

### Story 26.5: Découvrir la catégorie du jour

En tant que camarade, je veux découvrir une question immédiatement jouable. **FR1, FR4, FR12 · M3 commun.**

1. Pour une fête autorisée, toute la troupe invitée retrouve le même tirage après reconnexion. Avec seulement le Malice Matin actif, le tirage fonctionne sans boucle.
2. Si plusieurs catégories sont possibles, éviter les répétitions pour la troupe et la personne quand le catalogue le permet. Deux fêtes du même jour ont des espaces séparés.
3. Le masque au chapeau peut annoncer brièvement le tirage. Sans animation, la question est lisible directement. Aucun dialogue obligatoire. Aucun accès du rôle principal aux préparatifs, même par URL.

### Story 26.6: Donner une idée en trente secondes

En tant que contributeur, je veux choisir, inventer ou changer de question et rejouer librement. **FR5, FR11 · M3 commun.**

1. Depuis l’accueil, chronométrer le premier envoi sur téléphone. Une suggestion suffit, une réponse libre accepte absurde et clin d’œil. Changer la question ne soumet rien.
2. Avant envoi, expliciter usage IA, attribution et téléchargement collectif. Conserver le texte original et distinguer choix et invention. Une nouvelle intention ajoute une idée, un double tap n’en ajoute qu’une.
3. Avant clôture, retirer une idée la rend indisponible au montage. À partir de la clôture, un envoi tardif est refusé avec accès à la loge, sans transformation automatique en mot privé.

### Story 26.7: Lever le rideau à 20 h même sans IA

En tant que membre, je veux rejoindre la même première que la personne fêtée et la revoir plus tard. **FR6, FR7, FR11 · M3 commun.**

1. Sur horloge serveur Paris, figer les réponses à la clôture proposée de 19 h 30. À 19 h 59 min 59 s, aucune lecture du cadeau ou des auteurs. À 20 h, servir une édition stable à tout membre autorisé, contributeur ou non.
2. Sans IA, produire un bulletin lisible. Zéro idée donne une création signée du chapeau, une idée donne un flash, trois idées donnent des rubriques. Aucune fausse attribution ni mesure de popularité.
3. Si aucun travailleur ne tourne ou si deux lecteurs arrivent ensemble, servir la même édition de secours. Une production tardive ne la remplace pas. Une révocation avant ouverture interdit toute diffusion concernée.

### Story 26.8: Deviner qui a inventé quoi

En tant que spectateur, je veux retrouver la patte de mes camarades après le spectacle. **FR8, FR11 · M3 commun.**

1. Pour chaque idée humaine retenue, montrer la formulation originale et proposer de deviner ou révéler directement. Distinguer « choisi » et « inventé ». Aucun classement.
2. Les leurres sont des membres autorisés ayant accepté ce rôle. Sans assez de choix, proposer la révélation directe. Avec zéro idée, omettre le jeu.
3. Un auteur peut apparaître plusieurs fois. Aucun indice de correction dans le chargement initial, les médias ou la fiche. Une réponse du chapeau ne devient jamais celle d’un membre.

### Story 26.9: Emporter le film et la fiche d’impro

En tant que membre, je veux télécharger les deux formats pour conserver le cadeau et lancer une scène. **FR6, FR9, FR11 · M3 commun.**

1. Pour le même récit publié, produire un court bulletin vidéo illustré avec sous-titres, pause et son sur demande, et un texte autonome copiable et téléchargeable. Aucun portrait réel. Tester sans son et avec réduction des mouvements.
2. La fiche comporte transcription, prémisse, rôles, contrainte, réplique et départ jouable. Un coach peut lancer la scène en la lisant seule. Aucun corrigé ni mot de loge.
3. Un non-contributeur autorisé peut télécharger les deux. Si le rendu manque, proposer la lecture et la fiche immédiatement, expliquer l’attente et achever la vidéo du même récit sans régénérer le texte. Réessayer une lecture ne crée aucun nouveau montage.

### Story 26.10: Signaler et retirer un cadeau

En tant que membre concerné, je veux signaler un contenu gênant et couper sa diffusion dans HatCast. **FR7, FR9, FR11 · M3 commun.**

1. Avant publication, exclure tout contenu douteux de la sélection, du secours et des crédits. Si rien ne reste, montrer l’édition du chapeau. Vérifier cette règle dès la collecte de 26.6.
2. Depuis le lecteur, signaler un extrait et masquer la version concernée en attendant examen par un responsable habilité. Une révocation invalide aussi les liens directs, miniatures, flux partiels, fiche et files de travail. Ne pas exposer les notes privées au responsable.
3. Après expiration ou retrait, refuser aussi la relecture depuis un autre compte sur le même appareil. Prévenir avant téléchargement que les copies déjà enregistrées échappent au rappel. Tester nettoyage et reprise après interruption.

### Story 26.11: Garantir un cadeau dans les limites du budget

En tant que responsable de La Malice, je veux que les fêtes restent possibles sans dépasser l’enveloppe IA commune. **FR10 · UI : N/A** — politique serveur et compteurs agrégés.

1. Si le plafond annuel global, la part anniversaire, le prix maximal ou l’autorisation du fournisseur manque, aucune dépense. Le rendu local reste disponible.
2. Avec deux productions concurrentes, réserver atomiquement le pire coût autorisé sur les deux enveloppes avant chaque appel, y compris les reprises. Avec 1 € restant et deux demandes de 0,70 €, au plus une part.
3. Un résultat de facturation incertain conserve sa réserve jusqu’au rapprochement. Rejouer la même opération ne double pas la charge. Vérifier changement d’année et relevé sans contenu personnel.

### Story 26.12: Renouveler les questions sans attendre

En tant que joueur, je veux des questions surprenantes même si je connais peu la personne. **FR4, FR10 · UI : N/A** — alimente les écrans de 26.5 et 26.6.

1. Préparer en lot des questions courtes en français et des suggestions liées à la catégorie. Le fournisseur reçoit les contraintes créatives sans données de membre. Écarter doublons, humiliations et demandes de secrets.
2. Si la réponse est invalide, tardive ou hors budget, le jeu fonctionne avec la réserve éditoriale. Changer de question n’appelle aucun fournisseur.
3. Tester un faux fournisseur et une horloge simulée. La même édition retrouve son lot. Aucun accès externe activé par défaut.

### Story 26.13: Relier les idées sans trahir leurs auteurs

En tant que spectateur, je veux reconnaître les apports humains dans une histoire cohérente. **FR6, FR10, FR11 · M3 commun.**

1. Sur autorisation et budget, demander une mise en scène structurée des seules idées éligibles, avec références opaques. Exclure notes, auteurs, dates, anecdotes de l’Avent et photos. Si la transmission est refusée, composer localement.
2. Refuser les références inconnues, citations déformées et sorties sensibles. Tester une instruction parasite dans une réponse. Une sortie invalide, trop chère ou tardive laisse place au secours.
3. Indiquer l’assistance IA, conserver le texte exact pour le jeu et distinguer raccords fictifs et contributions. Le film et la fiche partagent les mêmes choix. Vérifier le retrait pendant le montage.

### Story 26.14: Changer de spectacle à chaque tirage

En tant que membre, je veux découvrir des univers qui changent au fil des anniversaires. **FR4, FR12 · M3 commun.**

1. Ajouter au bulletin le spectacle de théâtre et la bande-annonce. Pour un titre seul, monter une affiche animée. Pour une menace seule, produire un teaser. Avec plusieurs idées, ajouter distribution ou rebondissement.
2. Pour chaque famille, fournir une version autonome du chapeau, un film court, une fiche jouable et des questions de réserve. Le tirage ignore les familles incomplètes.
3. À histoire différente, faire varier illustration et rythme. Comparer les trois rendus sur téléphone sans déplacer les commandes. Les médias facultatifs restent plafonnés et remplaçables localement.

### Story 26.15: Découvrir un documentaire, une prédiction ou une cérémonie

En tant que membre, je veux retrouver aussi la tendresse et l’absurde dans les cadeaux. **FR12 · M3 commun.**

1. Décliner le documentaire animalier, le tirage de prédictions et les Malice Awards. Avec une idée, montrer respectivement une observation, une carte ou un diplôme. Ne jamais présenter la fiction comme un fait personnel.
2. Pour chaque catégorie, jouer zéro, une et plusieurs idées dont deux du même auteur. Vérifier le secours local, l’export des deux formats et le jeu facultatif.
3. La voix éventuelle est facultative et sans imitation d’un membre. L’expérience reste compréhensible en mode silencieux. Le masque et le chapeau restent ponctuels.

### Hypothèses de recette et limites

Pour des essais fictifs reproductibles, ouvrir discrètement à 18 h la veille, clore à 19 h 30 et révéler à 20 h heure de Paris. Tester le 29 février le 28 en année non bissextile sans modifier la date mémorisée. Simuler une conservation de 30 jours pour tester l’expiration, avec accès limité aux membres présents à la première et toujours membres. Ce sont des paramètres de test. Avant activation réelle, arrêter les règles du 29 février, de conservation, de retrait et d’accès historique. Sans décision, garder la fonction désactivée hors essais.

### Vérification transversale

NFR1 → 26.6 chronométré. NFR2 → 26.7 et 26.9 sur horloge contrôlée. NFR3 → critères M3 et lecteur 26.9. NFR4 → refus croisés et concurrence 26.10–26.13. NFR5 → 26.8, 26.9 et 26.13. Le contrôle porte sur le plan. Les tests de livraison restent à exécuter.
