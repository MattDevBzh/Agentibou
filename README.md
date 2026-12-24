# Agentibou

**Du code. Et un peu de compagnie.**
Un petit personnage animé sur ton bureau qui vit au rythme de tes agents IA — Codex, Claude Code, GitHub Copilot, Mistral Vibe. Il réfléchit quand ils réfléchissent, pianote quand ils codent, et célèbre chaque réponse terminée.

<p align="center">
  <a href="https://mattdevbzh.github.io/Agentibou/#demo"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/visuels/agentibou-fixe.webp"><img src="./docs/visuels/agentibou.webp" width="580" alt="Agentibou · Voir Vic au travail dans la démo interactive"></picture></a>
</p>

<p align="center">
  <a href="https://github.com/MattDevBzh/Agentibou/releases/latest"><img src="https://img.shields.io/github/v/release/MattDevBzh/Agentibou?style=flat-square&label=version" alt="Version"></a>
  <a href="https://github.com/MattDevBzh/Agentibou/actions/workflows/ci.yml"><img src="https://github.com/MattDevBzh/Agentibou/actions/workflows/ci.yml/badge.svg" alt="Tests"></a>
  <img src="https://img.shields.io/badge/Windows%20x64%20·%20macOS%20Apple%20Silicon-disponible-304c3a?style=flat-square" alt="Plateformes">
  <img src="https://img.shields.io/badge/100%25%20local-aucun%20compte-679b70?style=flat-square" alt="Local first">
  <a href="LICENSE"><img src="https://img.shields.io/badge/code-MIT-304c3a?style=flat-square" alt="Licence MIT"></a>
</p>

<p align="center">
  <a href="https://mattdevbzh.github.io/Agentibou/#demo"><strong>▶ Essayer la démo</strong></a> &nbsp;·&nbsp;
  <a href="https://github.com/MattDevBzh/Agentibou/releases/latest"><strong>⬇ Télécharger</strong></a> &nbsp;·&nbsp;
  <a href="#installer"><strong>Installer</strong></a> &nbsp;·&nbsp;
  <a href="https://github.com/MattDevBzh/Agentibou/issues">Signaler un problème</a>
</p>

---

## Installer

| Plateforme | Fichier | Comment |
|---|---|---|
| **Windows x64** | `.exe` | Lancer l'installateur — s'installe pour ton utilisateur, préférences conservées hors du dossier programme. [Guide Windows](docs/INSTALLER-WINDOWS.md) |
| **Mac Apple Silicon** | `.dmg` ou `.zip` | Ouvrir le `.dmg`, glisser Agentibou dans Applications |

> **Bêta** : distributions sans signature éditeur ni notarisation. Le système peut bloquer l'ouverture — vérifie la provenance du fichier avant d'autoriser. Paquets construits par GitHub Actions.

## Ce que fait ton compagnon

- **Quatre humeurs** : repos, réflexion, travail, célébration de fin de réponse — plus attente et erreur.
- **Six compagnons** inclus : Vic, Paprika, Basil, Tempo, Mochi et **Misty** (aux couleurs Mistral). Renommables, importables (planches PNG/WebP 8×9), un personnage par outil ou le même partout.
- **Des bulles par session** : plusieurs sessions suivies en parallèle, modèle affiché, clic pour retrouver le projet.
- **La pause Carambar** : un mode fun optionnel qui fait apparaître des blagues familiales au repos — 200 blagues, zéro appel réseau.
- **Quotas par outil** : consommation de chaque fournisseur affichée au même endroit (fenêtres Codex, relevés Claude, quota Copilot, tokens et plan Vibe).
- **Clic droit** sur un avatar : modèles, bulles, consommation affichables séparément, taille réglable, tout est mémorisé.

> « Terminé » signifie que l'agent a fini **sa réponse** — pas que le code est validé, testé ou déployé.

## Tes outils

| Outil | Connexion | Limites |
|---|---|---|
| **Codex** | Détection automatique des journaux locaux | Format interne ; sessions cloud non synchronisées |
| **Claude Code** | Bouton « Connecter sur ce poste », puis redémarrage des sessions | Hooks locaux |
| **Copilot CLI** | Bouton « CLI · Ce poste », puis redémarrage | Hooks utilisateur ; version récente du CLI requise |
| **Copilot / VS Code** | Bouton VS Code pour chaque projet | Mode Agent, hooks autorisés dans le projet |
| **Copilot / Visual Studio** | Bouton Visual Studio par solution, outil `agentibou_state` | MCP indicatif : dépend des appels de l'agent |
| **Mistral Vibe** | Bouton « Connecter sur ce poste », puis redémarrage | Hooks `~/.vibe/hooks.toml` ; quota du compte non exposé localement |

## Tes données restent chez toi

C'est le principe fondateur : **le suivi tourne à 100 % sur ton ordinateur**.

- Le bridge ne conserve **jamais** les prompts, arguments d'outils ou réponses : uniquement fournisseur, session, projet, état et heure. Les compteurs de tokens Vibe sont des métadonnées, pas du contenu.
- Aucune création de compte, aucune API payante, aucune télémétrie. Seule la recherche de mise à jour contacte GitHub.
- Données dans `~/.agentibou` (`%USERPROFILE%\.agentibou` sur Windows) ; variables `AGENTIBOU_HOME` et `VIBE_HOME` respectées. Désinstaller l'app ne supprime pas tes données — et aucun démarrage automatique n'est installé. Pour déconnecter un outil, retire les entrées Agentibou de ses hooks (`~/.copilot/hooks/agentibou.json`, `~/.vibe/hooks.toml`, settings Claude…) : le guide de chaque outil les détaille.

## Mises à jour

Windows vérifie au démarrage puis toutes les six heures ; le téléchargement se fait en arrière-plan et **« Redémarrer pour installer »** n'agit qu'à ton initiative. Sur Mac non signé, l'app signale la nouvelle version et ouvre son téléchargement. [Publier une version](docs/PUBLIER.md).

## Développer

Node.js 22+ et npm :

```sh
npm ci
npm start            # lancer l'app
npm test             # tests unitaires
npm run test:ui      # tests Electron (données temporaires isolées)
npm run site:build   # générer le site Atelier dans output/site/
```

Le [bridge](scripts/bridge.cjs) normalise les événements, [state.cjs](src/state.cjs) garde l'état des sessions, [sprite.js](src/sprite.js) anime les planches. Pour suivre un événement de bout en bout, commence par [test/copilot-cli.test.cjs](test/copilot-cli.test.cjs). Guide de publication : [docs/PUBLIER.md](docs/PUBLIER.md). Créer un compagnon : [docs/CREER-UN-COMPAGNON.md](docs/CREER-UN-COMPAGNON.md).

## Illustrations

Vic, Paprika, Basil, Tempo, Mochi et Misty sont des illustrations personnalisées incluses dans Agentibou, renommables dans **Compagnons → Renommer** (noms locaux, conservés au redémarrage). Leurs planches utilisent une grille 8 × 9 de 1536 × 1872 pixels. **Le code est sous licence [MIT](LICENSE) ; cette licence ne couvre pas les illustrations**, qui restent des créations originales sans droit de réutilisation.

---

<p align="center">Fait pour coder en bonne compagnie.</p>
