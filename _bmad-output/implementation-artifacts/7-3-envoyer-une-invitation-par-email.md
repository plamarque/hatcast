---
feature_branch: codex/invitation-externe-email
baseline_commit: 3ad22780
---

# Story 7.3 : Envoyer une invitation par email

Status: done

## Story

En tant qu’organisateur, je veux pouvoir envoyer une invitation par e-mail à toute personne ajoutée ou déjà présente, quel que soit son rôle, afin qu’elle comprenne l’invitation et puisse accéder à son espace dans HatCast.

## Proposition d’e-mail

La [maquette HTML](invitation-email-apercu.html) reprend la présentation des notifications HatCast existantes : logo, filet violet, carte claire, tutoiement et bouton violet. Même trame pour tous les rôles, avec contexte adapté à l’ajout : troupe, saison ou spectacle. Maquette validée.

**Objet :** `[Troupe] t’invite sur HatCast`

**Titre :** « Une invitation sur HatCast »

Bonjour [prénom],

**[Troupe]** t’invite à la rejoindre sur HatCast.

Retrouve [la troupe / la saison / le spectacle] et les informations qui te concernent en te connectant ou en créant ton compte.

**Bouton :** « Ouvrir dans HatCast »

Cet e-mail t’a été envoyé à la demande de [Troupe].

## Acceptance Criteria

1. **Ajout :** après ajout d’une personne, quel que soit son rôle, confirmer l’ajout et proposer « Envoyer une invitation par e-mail » ou « Plus tard ». Le carnet externe non lié permet la saisie. Pour un ajout limité au spectacle, renseigner l’adresse dans le formulaire ou choisir « Ajouter sans invitation ».
2. **Personne déjà présente :** proposer « Envoyer une invitation » dans son menu à trois points. Afficher l’adresse enregistrée. Une correction directe est réservée au carnet externe non lié. Le contexte de départ détermine la destination proposée ; si plusieurs destinations sont possibles, demander laquelle partager.
3. **Envoi :** afficher la destination et le contexte avant confirmation. Réutiliser la maquette validée. Confirmer l’envoi accepté par le service d’e-mail ; en cas d’échec, expliquer et proposer de réessayer, sans annuler l’ajout. Ne pas prétendre que le message a été lu ou remis en boîte.
4. **Réception :** l’e-mail présente la troupe et, lorsque pertinent, la saison ou le spectacle. Son bouton ouvre une invitation propre au destinataire, sans communiquer de données privées dans l’URL. Les droits restent ceux de son rôle et de son invitation existante.
5. **Connexion :** si la personne n’est pas connectée, lui proposer la connexion Google ou e-mail/mot de passe et l’inscription existante, en conservant la destination. Si elle est déjà connectée, vérifier son identité avant de continuer.
6. **Association :** si le compte possède l’adresse vérifiée de l’invitation, associer la personne à l’entrée existante sans doublon et l’emmener vers le contexte invité. Si une adresse différente est utilisée, expliquer la situation et proposer de se connecter avec la bonne adresse ou de contacter l’organisateur ; ne pas fusionner automatiquement deux comptes.
7. **Après connexion :** afficher le contexte auquel la personne a réellement accès : troupe pour un membre, saison ou spectacle autorisé pour un externe selon son périmètre. Si ce contexte a disparu ou que l’invitation n’est plus valable, l’indiquer et inviter à contacter l’organisateur.
8. **Renvoi :** la même action du menu permet de renvoyer le message après confirmation. Chaque envoi reflète les droits en vigueur ; les liens précédents restent utilisables au maximum sept jours, sous réserve de la même adresse et de droits encore actifs.

## Acceptance Criteria — Material 3 (UI)

UX-DR11 et [checklist M3](../../docs/v2/technical/FRONTEND_UI.md). Dialog, menu, champs et boutons Material. Tokens du thème, cibles de 48 px, erreurs annoncées et lecture à 390 px. Chrome global inchangé.

## Tasks / Subtasks

- [x] AC 1–3 et 8. Actions après ajout individuel, menu et envoi explicite.
- [x] AC 4–7. Retour de connexion, contrôle de l’adresse et du périmètre.
- [ ] Recette humaine mobile et réception réelle sur une adresse autorisée.

## Dev Notes

Le carnet seul ouvre l’agenda public en lecture seule. L’ajout au seul spectacle autorise sa consultation. Une inscription active à la saison est nécessaire pour répondre. Les adresses de comptes liés se corrigent sur le compte. Un renvoi crée un lien supplémentaire valable sept jours. La story 7.1 reste indépendante.

## Dev Agent Record

Recette locale validée par Patrice le 15 décembre 2026. Réception dans Mailpit et connexion avec compte fictif. Disponibilité refusée au carnet puis au spectacle seul, acceptée après inscription à la saison. Vérification de clôture réussie avec 49 tests API et 116 tests Angular.

## Recette sur les données fictives

1. Ouvrir Membres des Improbots avec Patrice, puis le menu d’Angie. Choisir Envoyer une invitation et contrôler l’adresse et la destination. Plus tard ferme sans envoi.
2. Confirmer. En mode offline, lire l’aperçu et ouvrir le lien de test. Patrice doit voir Changer de compte. Se connecter avec Angie pour rejoindre Les Improbots.
3. Revenir comme Patrice. Ajouter un membre fictif par adresse. Vérifier la proposition d’envoi après ajout, puis fermer et retrouver la personne dans la liste.
4. Ajouter un externe à une saison, puis un autre à un spectacle. Vérifier la destination indiquée. Vérifier le refus des disponibilités avant inscription à la saison, y compris après un ajout au spectacle seul, puis leur enregistrement après inscription.
5. Pour vérifier le retrait, conserver le lien d’un membre fictif puis désactiver son accès. Le lien doit être indisponible.

La réception en boîte et le retour depuis un vrai lien de vérification Identity Platform demandent une recette connectée séparée.
