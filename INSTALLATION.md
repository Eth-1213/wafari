# Installer Wafari

Wafari est publié sous forme d'installeur : Wafari_<version>_x64-setup.exe. Il s'installe pour l'utilisateur courant, sans droits administrateur, et utilise Microsoft Edge WebView2, déjà présent sur Windows 10 et 11.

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

Chaque version publie SHA256SUMS.txt. Dans PowerShell :

    Get-FileHash .\Wafari-1.2.2_x64-setup.exe -Algorithm SHA256

La valeur doit correspondre à la ligne du fichier.

## Rendre l'installeur conforme

Windows ne fait confiance qu'à un binaire signé par un certificat de signature de code, nominatif et vérifié.

1. **Certificat OV ou EV** : environ 200 à 500 euros par an, avec vérification d'identité. L'EV retire l'avertissement immédiatement, l'OV demande ensuite un peu de réputation.
2. **Azure Trusted Signing** : peu cher, mais réservé aux organisations ayant au moins trois ans d'existence vérifiable.
3. **SignPath Foundation** : signature gratuite pour les projets open source publics, sur candidature.

L'installeur porte déjà les métadonnées d'éditeur : nom, version, description, copyright et catégorie. La signature est la seule pièce qui manque, et elle s'ajoute à la compilation dès qu'un certificat est disponible.

## Signaler un faux positif

Si Microsoft Defender bloque le fichier : <https://www.microsoft.com/en-us/wdsi/filesubmission>
