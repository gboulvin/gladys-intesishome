# IntesisHome

Pilotez vos climatiseurs Intesis depuis Gladys via le cloud IntesisHome : marche/arrêt, mode, consigne et vitesse du ventilateur.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **IntesisHome** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** et saisissez l'**identifiant** et le **mot de passe** de votre compte IntesisHome (celui de l'application mobile IntesisHome). Vous pouvez changer l'**intervalle de rafraîchissement** (120 s par défaut, une minute minimum). Enregistrez, puis utilisez **Tester la connexion** : l'intégration indique combien de climatiseurs elle a trouvés.

L'intégration passe uniquement par le cloud IntesisHome : une connexion internet est nécessaire. Les identifiants sont conservés par Gladys et jamais écrits dans les logs.

## Utilisation

Lancez une recherche d'appareils : chaque climatiseur du compte est proposé. Chacun fournit :

- **Alimentation**, **Mode** (auto, froid, chaud, déshumidification, ventilation), **Consigne** (10–35 °C) et **Vitesse du ventilateur**, tous commandables ;
- **Température de la pièce**, en lecture seule.

La vitesse du ventilateur est la valeur brute de l'appareil (0 signifie en général automatique) : les vitesses disponibles dépendent de votre modèle.

## Scènes et tableaux de bord

**Déclencheurs**

- _Climatiseur modifié_ : un climatiseur a été allumé, éteint ou a changé de mode (filtre par appareil, alimentation ou mode).
- _Climatiseur hors ligne_ : le cloud ne reçoit plus de données d'un climatiseur.

**Actions**

- _Régler le mode_ : éteint un climatiseur ou règle son mode (il est allumé).
- _Régler la consigne_ : règle la température de consigne.
- _Rafraîchir les climatiseurs_ : lit le cloud immédiatement.

**Widget** — _Climatiseurs_ : température, consigne et état de trois climatiseurs au plus, avec un bouton de rafraîchissement.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-intesishome/issues).
