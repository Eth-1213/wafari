# Installer Wafari

Un seul fichier suffit, toujours le même : **Installer-Wafari.exe**.

Ce dépôt est un fork de [Gmo657/wafari](https://github.com/Gmo657/wafari). L'installateur en ligne et les mises à jour du code actuel lisent le projet d'origine.

Lien de téléchargement, qui donne toujours la dernière version publiée là-bas : <https://github.com/Gmo657/wafari/releases/latest/download/Installer-Wafari.exe>

Les versions publiées sur ce fork : <https://github.com/Eth-1213/wafari/releases/latest>. Elles peuvent être en retard sur le code de `main` (version 1.4.3 dans les sources).

Ce petit installateur télécharge la dernière version de Wafari (avec une barre d'avancement), puis l'installe pour l'utilisateur courant, sans droits administrateur. Il utilise Microsoft Edge WebView2, déjà présent sur Windows 10 et 11.

## Mises à jour

Wafari cherche tout seul les nouvelles versions au lancement, puis toutes les heures, et aussi au retour sur la fenêtre si la dernière recherche date d'au moins quinze minutes. Quand une version est disponible, un bandeau s'affiche sous la barre d'outils : rien ne s'installe sans un clic sur **Mettre à jour**. On peut aussi lancer la recherche dans **Réglages › Avancées › Mises à jour**, où figure le numéro de version.

Pour les mises à jour, `latest.json` (à la racine du dépôt d'origine, branche `main`) pointe vers le setup signé, rangé dans la release à part « mises-a-jour » : la page de la dernière version du projet d'origine ne montre que `Installer-Wafari.exe`.

Les mises à jour sont signées : Wafari refuse tout fichier qui ne l'est pas avec la clé de Wafari.

## Si Windows bloque le fichier

Deux mécanismes différents peuvent intervenir. Le message affiché indique lequel.

### 1. SmartScreen : « Windows a protégé votre ordinateur »

C'est un avertissement de réputation, pas une détection de virus. Un fichier récent, peu téléchargé et non signé n'a pas encore de réputation.

Cliquez sur **Informations complémentaires**, puis **Exécuter quand même**.

### 2. Contrôle intelligent des applications (Smart App Control)

Sur Windows 11, ce réglage n'offre aucun bouton « exécuter quand même » : il refuse tout programme dont la signature ou la réputation n'est pas reconnue.

Pour installer Wafari, il faut le désactiver : **Sécurité Windows → Contrôle des applications et du navigateur → Contrôle intelligent des applications → Désactivé**. Attention, le remettre en marche demande une réinstallation de Windows : c'est un choix à faire en connaissance de cause.

Aucune modification du programme ne fait passer un binaire non signé devant ce contrôle.

## Vérifier le fichier

La dernière release du projet d'origine ne publie plus de fichier de sommes. Pour comparer deux téléchargements, ou noter l'empreinte du fichier, dans PowerShell :

    Get-FileHash .\Installer-Wafari.exe -Algorithm SHA256

La release v1.4.0 encore publiée sur ce fork contient encore `SHA256SUMS.txt`.

## Rendre l'installeur conforme

Windows ne fait confiance qu'à un binaire signé par un certificat de signature de code, nominatif et vérifié.

1. **Certificat OV ou EV** : environ 200 à 500 euros par an, avec vérification d'identité. L'EV retire l'avertissement immédiatement, l'OV demande ensuite un peu de réputation.
2. **Azure Trusted Signing** : peu cher, mais réservé aux organisations ayant au moins trois ans d'existence vérifiable.
3. **SignPath Foundation** : signature gratuite pour les projets open source publics, sur candidature.

L'installeur porte déjà les métadonnées d'éditeur : nom, version, description, copyright et catégorie. La signature est la seule pièce qui manque, et elle s'ajoute à la compilation dès qu'un certificat est disponible.

## Signaler un faux positif

Si Microsoft Defender bloque le fichier : <https://www.microsoft.com/en-us/wdsi/filesubmission>
