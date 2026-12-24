# Agentibou 0.10.0

- **Mistral Vibe** rejoint les agents suivis : bouton **Connecter sur ce poste** dans **Connexions**, qui écrit les hooks dans `~/.vibe/hooks.toml` (ou `$VIBE_HOME/hooks.toml`). Redémarrer les sessions Vibe pour charger les hooks. États suivis : réflexion (`pre_agent`), travail (`pre_tool`), retour en réflexion (`post_tool`), réponse terminée (`post_agent`, session principale uniquement — les sous-agents ne déclenchent pas de fausse célébration), attente (`notification:approval_requested`), erreur (`notification:turn_failed`) et repos (`session_start`/`session_end`). L'activité des sous-agents est attribuée à la session parente. Le modèle est lu dans les métadonnées de début de session ; un changement de modèle en cours de session n'est pas détecté.
- **Quotas par outil** : une nouvelle section du tableau de bord affiche la consommation de chaque fournisseur au même endroit. Codex (fenêtres 5 h / 7 j et tokens), Claude (relevés Claude Desktop), Copilot CLI (quota du compte) et désormais **Vibe** : tokens cumulés par conversation (sous-agents inclus, lus via un hook `post_llm` qui ne modifie jamais l'état de la session) et nom du plan lu dans le cache local de Vibe — seul le nom du plan est conservé, aucun identifiant. Le pourcentage de quota du compte Vibe n'est pas exposé localement : il n'est pas affiché. Copilot dans VS Code et Visual Studio n'exposent pas de quota.
- **Misty**, un sixième compagnon inclus, aux couleurs de Mistral (dégradé jaune → orange, toupet flamme). Sa planche 1536 × 1872 est générée par `scripts/build-misty-companion.cjs` et elle est aussi à essayer sur le site.
- Le nom **Copilot · Visual Studio** est harmonisé entre le tableau de bord et les fenêtres flottantes.
- La grille des connexions s'adapte au nombre d'outils au lieu d'imposer trois colonnes fixes.
- Correctif de robustesse des tests : le test des hooks Copilot CLI sous Windows dispose d'un délai de démarrage porté à 20 s (les runners Windows récents démarrent PowerShell plus lentement).

# Agentibou 0.8.2

- Cinq compagnons inclus dès l’installation : **Vic**, **Paprika** (ex-Toktokette), **Basil** (ex-Toktok), **Tempo** (ex-Bastien) et **Mochi** (ex-Chaton).
- Un bouton **Renommer** sur chaque fiche dans **Compagnons**, pour les personnages inclus comme pour les compagnons importés. Le nom est conservé au redémarrage et actualisé dans les sélections et les fenêtres flottantes.
- Les compagnons auparavant importés deviennent inclus sans doublon et conservent leurs affectations aux outils. Les noms déjà personnalisés sont conservés.
- Les cinq personnages sont également à essayer sur le site.

Sous Windows, chercher une mise à jour dans Agentibou puis cliquer sur **Redémarrer pour installer** lorsque le téléchargement est prêt. Les préférences et compagnons importés sont conservés.

Sur Mac Apple Silicon, télécharger la nouvelle version et copier Agentibou.app dans Applications. Les contrôles stricts des signatures du DMG/ZIP ajoutés en 0.8.1 restent obligatoires. La bêta n’est pas notarifiée par Apple ; une autorisation dans **Réglages Système → Confidentialité et sécurité → Ouvrir quand même** peut être nécessaire après un premier essai d’ouverture.
