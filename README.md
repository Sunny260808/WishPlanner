# WishPlanner

Aide à la décision pour les vœux de **Genshin Impact** : « est-il réaliste d'obtenir ce personnage ou cette arme, d'ici cette date ? »

Outil de fan, **non officiel, sans lien avec HoYoverse**. Il complète des outils comme paimon.moe et Genshin Optimizer, il ne les remplace pas.

## Ce que fait l'outil
- **Simulation** : probabilité d'obtenir un personnage (C0 à C6) ou une arme (R1 à R5) avec un nombre de vœux donné, ou nombre de vœux pour une probabilité visée. Calcul **exact** (chaîne de Markov), pas de tirage aléatoire : 50/50, garantie, Éclat de radiance, point de destin.
- **Planificateur** : plan sur plusieurs bannières avec un revenu de primogemmes par phase. Le résultat vient de simulations (Monte-Carlo, dans un Web Worker) : la marge d'erreur est affichée.
- **Historique** : import d'un historique de vœux (export paimon.moe ou UIGF), profils par compte, bilan de chance, collection importée depuis un export Genshin Optimizer (personnages et armes seulement).

## Vie privée
Tout se passe **dans ton navigateur**. Aucune donnée n'est envoyée à un serveur ; les fichiers importés sont lus sur place. L'identifiant de compte (UID) d'un historique n'est jamais lu ni stocké, et les artefacts d'un fichier Genshin Optimizer sont ignorés. Les données restent dans le stockage local du navigateur.

## Limites à connaître
- Les taux de la bannière arme ne sont pas tous documentés officiellement : la montée du taux de 5★ arme est une hypothèse, calée sur le taux consolidé de 1,85 %, et isolée dans `src/engine/rates.ts`.
- Le Planificateur n'invente jamais de revenu : il vaut 0 tant que tu ne l'as pas saisi.
- Les noms et le calendrier sont embarqués : sans mise à jour, un personnage très récent n'est pas reconnu (voir `npm run update-data`).

## Lancer le projet
Il faut [Node.js](https://nodejs.org) (développé avec Node 26).

```
npm ci --ignore-scripts
npm run dev
```

| Commande | Effet |
|---|---|
| `npm run dev` | serveur de développement |
| `npm run build` | version finale dans `dist/` |
| `npm test` | tests (Vitest) |
| `npm run check` | vérification des types |
| `npm run update-data` | rafraîchit le calendrier des bannières et les noms (téléchargement sécurisé) |

## Données et licences
Le calendrier vient de [TeyvatGuide](https://github.com/BTMuli/TeyvatGuide) et les noms de [genshin-db](https://github.com/theBowja/genshin-db), tous deux sous licence MIT : voir `THIRD_PARTY_NOTICES.md`. Genshin Impact et son contenu appartiennent à HoYoverse. Aucune image du jeu n'est embarquée.

## Licence
[MIT](LICENSE).
