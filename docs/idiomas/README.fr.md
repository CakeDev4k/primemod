<!-- Gerado por docs/idiomas/gerar.mjs: não edite aqui. -->
<p align="center"><a href="../../README.md">Português</a> · <a href="../../docs/idiomas/README.en.md">English</a> · <a href="../../docs/idiomas/README.es.md">Español</a> · <b>Français</b> · <a href="../../docs/idiomas/README.de.md">Deutsch</a> · <a href="../../docs/idiomas/README.it.md">Italiano</a> · <a href="../../docs/idiomas/README.ja.md">日本語</a> · <a href="../../docs/idiomas/README.ko.md">한국어</a> · <a href="../../docs/idiomas/README.ru.md">Русский</a> · <a href="../../docs/idiomas/README.zh.md">简体中文</a></p>

<p align="center"><img src="../icone.png" width="140" alt="PrimeMod"></p>

<h1 align="center">PrimeMod</h1>

<p align="center"><b>De petites améliorations pour Adobe Premiere Pro, dans un seul panneau.</b><br>
Chaque mod a son interrupteur : activez seulement ce que vous voulez, avec Premiere ouvert.</p>

<p align="center">
<a href="https://www.threshold-editor.com/api/primemod/download?os=windows"><b>⬇ Télécharger · Windows (.exe)</b></a>
&nbsp;&nbsp;|&nbsp;&nbsp;
<a href="https://www.threshold-editor.com/api/primemod/download?os=mac"><b>⬇ Télécharger · Mac (.dmg)</b></a>
</p>

<p align="center"><sub>La version Mac ne contient qu'une partie des mods, et personne ne l'a encore testée dans un vrai Premiere sur Mac.</sub></p>

> [!WARNING]
> **Prototype.** Les mods s'insèrent dans Premiere pendant qu'il tourne. Travaillez sur une copie de votre projet.
> Premiere 2020 (14.9) ou plus récent. Testé sur 2020, 2024, 2026 et 2027 ; les autres versions devraient marcher, mais personne ne les a testées.
> Ce projet n'est ni réalisé, ni soutenu, ni approuvé par Adobe.

## Installer

1. Fermez Premiere et ouvrez l'installateur. Windows affiche « Éditeur inconnu » ; si le Contrôle intelligent des applications est activé, il bloque l'installateur.
2. Cliquez sur le bouton pour tout installer, ou choisissez les mods un par un.
3. Dans Premiere, ouvrez **Window > Extensions > PrimeMod** et activez ce que vous voulez. Aucun redémarrage nécessaire.

<p align="center"><img src="../painel.png" width="100%" alt="PrimeMod"></p>

## Ce que fait chaque mod

Du plus utile au plus simple. Les animations sont des dessins qui expliquent chaque fonction, pas des captures de Premiere, et leurs textes sont en portugais. Quand une étape dit « ci-dessous » ou « ci-dessus », il s'agit des options du mod dans le panneau PrimeMod.

### Les points forts

Ce qui change la façon d'animer et de monter.

#### Courbes

Tirez les poignées et voyez le rythme changer.

1. Sélectionnez un clip avec des images clés.
2. Dans Options d'effet, cliquez sur le bouton de courbe ou appuyez sur F1.
3. Tirez les poignées. Ctrl+Z annule un changement à la fois.

<p align="center"><img src="../gifs/curvas.gif" width="100%" alt="Courbes: Tirez les poignées et voyez le rythme changer."></p>

#### Texte animé

Préréglages qui animent lettre par lettre, avec images clés.

1. Cliquez sur l’icône T, à la ligne Texte des Options d’effet, ou clic droit dans la timeline.
2. Choisissez une entrée, une sortie ou un mouvement continu. Dans Rebond, donnez du ressort à l’arrivée.
3. Donnez une courbe aux images clés In et Out : chaque lettre la suit. Les autres réglages sont dans Text Motion.
4. Changer de préréglage conserve le timing déjà réglé.

<p align="center"><img src="../gifs/texto-animado.gif" width="100%" alt="Texte animé: Préréglages qui animent lettre par lettre, avec images clés."></p>

#### Puppet

Des épingles, et chaque partie bouge seule.

1. Choisissez un clip et cliquez sur l'épingle, sous les Outils de Premiere.
2. Dans le moniteur, cliquez sur l'image : chaque clic pose une épingle.
3. Tirez une épingle et l'image se plie. Les autres retiennent le reste.
4. Alt + clic retire une épingle. Échap désactive l'outil.

<p align="center"><img src="../gifs/puppet.gif" width="100%" alt="Puppet: Des épingles, et chaque partie bouge seule."></p>

#### Parenting

Tirez le fil jusqu'au parent et il suit.

1. Installez l'enregistreur Parenting et activez Courbes.
2. Dans le graphe, tirez le fil de la ligne Parent jusqu'au clip parent.
3. Libérer supprime la liaison.

<p align="center"><img src="../gifs/parenting.gif" width="100%" alt="Parenting: Tirez le fil jusqu'au parent et il suit."></p>

#### Expressions

Une ligne de texte fait trembler, boucler ou tourner toute propriété.

1. Dans Options d'effet, maintenez Alt et cliquez sur le chronomètre de la propriété.
2. Écrivez l'expression ou choisissez dans Préréglages. Ctrl + Enter applique.
3. Le = rouge marque la ligne : cliquez dessus pour modifier ou retirer. Ctrl+Z n'annule pas.
4. Les images clés de l'expression sont semi-transparentes. Modifiez les vôtres, elle se recalcule.

<p align="center"><img src="../gifs/expressoes.gif" width="100%" alt="Expressions: Une ligne de texte fait trembler, boucler ou tourner toute propriété."></p>

#### Thème

Une palette prête ou la vôtre, partout.

1. Activez Thème dans le panneau PrimeMod.
2. Choisissez une palette.
3. Une autre couleur ? Créez la vôtre, couleur par couleur.

<p align="center"><img src="../gifs/tema.gif" width="100%" alt="Thème: Une palette prête ou la vôtre, partout."></p>

#### Montage fluide

Le montage glisse jusqu'à sa place.

1. Faites défiler ou zoomez comme d'habitude.
2. Dans Mouvement, choisissez départ et arrêt.
3. Si c'est lent, baissez la Durée.

<p align="center"><img src="../gifs/timeline-suave.gif" width="100%" alt="Montage fluide: Le montage glisse jusqu'à sa place."></p>

#### Menus

Avec icônes, condensé, en groupes ou en colonnes.

1. Clic droit sur un clip, comme d'habitude.
2. Choisissez ci-dessus la disposition. Aucune option n'est perdue : le reste est dans Plus ou dans son groupe.
3. Les autres menus contextuels ont le même style et les icônes, dans l'ordre habituel.
4. Les menus du haut (File, Edit...) ont le même style, avec tout à sa place habituelle.

<p align="center"><img src="../gifs/menus.gif" width="100%" alt="Menus: Avec icônes, condensé, en groupes ou en colonnes."></p>

### Pour monter plus vite

Ce qui vous évite des clics chaque jour.

#### Miniature au survol

Arrêtez la souris : l'image apparaît, sans bouger la tête.

1. Arrêtez la souris sur un clip du montage.
2. L'image de ce point apparaît, comme dans le moniteur.
3. La souris bouge, elle disparaît. Coins, cadre, ombre et délai se règlent ci-dessous.

<p align="center"><img src="../gifs/miniatura.gif" width="100%" alt="Miniature au survol: Arrêtez la souris : l'image apparaît, sans bouger la tête."></p>

#### Mini-carte

Toute la séquence sur une bande, et un clic vous y emmène.

1. La bande est au-dessus de la règle du montage.
2. Cliquez n'importe où pour y amener la tête de lecture.
3. La zone claire est ce qui est à l'écran, avec les pistes visibles. Glissez-la pour défiler.

<p align="center"><img src="../gifs/minimapa.gif" width="100%" alt="Mini-carte: Toute la séquence sur une bande, et un clic vous y emmène."></p>

#### J-Cut et L-Cut

Seule la vidéo, ou seul le son, passe sur le voisin.

1. Alt + clic sur un clip prend seulement la vidéo ou seulement le son ; Alt + Maj + clic ajoute le voisin.
2. Faites glisser la coupe entre les deux.
3. L'animation du début du clip suit la coupe.

<p align="center"><img src="../gifs/jl-cut.gif" width="100%" alt="J-Cut et L-Cut: Seule la vidéo, ou seul le son, passe sur le voisin."></p>

#### Zoom à la molette

Tournez simplement la molette : le zoom va là où se trouve la souris. **Alt + molette** fait maintenant défiler le montage.

<p align="center"><img src="../gifs/zoom-na-roda.gif" width="100%" alt="Zoom à la molette: Tournez simplement la molette : le zoom va là où se trouve la souris. Alt + molette fait maintenant défiler le montage."></p>

#### Lecture continue

La tête saute au point et la vidéo continue.

1. Lancez la lecture.
2. Cliquez sur le montage ou la règle : la vidéo reprend de là.
3. Pour arrêter, espace, comme d'habitude.

<p align="center"><img src="../gifs/tocar-sem-parar.gif" width="100%" alt="Lecture continue: La tête saute au point et la vidéo continue."></p>

#### Insérer dans le montage

Clic droit sur l'espace vide, et il apparaît là.

1. Faites un clic droit sur un espace vide du montage, entre les clips ou après eux.
2. Créer ici : calque d'effets, null, couleur, texte ou une nouvelle séquence.
3. Importer ici : ce que vous avez copié, les téléchargements récents, les derniers utilisés ou un fichier du PC.
4. Il arrive au temps et sur la piste du clic. Rien n'est effacé : dans un petit vide, il en prend la taille.

<p align="center"><img src="../gifs/inserir.gif" width="100%" alt="Insérer dans le montage: Clic droit sur l'espace vide, et il apparaît là."></p>

#### Coller des fichiers

Ctrl + V, et elle est dans le montage.

1. Copiez une image du navigateur, une capture ou des fichiers d'un dossier.
2. Cliquez sur le montage et appuyez sur Ctrl + V.
3. Se place à la tête de lecture, sur la première piste libre : rien n'est effacé.
4. L'image est stockée dans le dossier PrimeMod, à côté du projet.

<p align="center"><img src="../gifs/colar-arquivos.gif" width="100%" alt="Coller des fichiers: Ctrl + V, et elle est dans le montage."></p>

#### Annuler l'imbrication

Ils reviennent dans le montage, et la vidéo reste identique.

1. Clic droit sur une imbrication, puis Annuler l'imbrication.
2. Les clips prennent sa place, avec mouvement, effets et volume.
3. L'imbrication reste dans le projet. Ctrl+Z la ramène.

<p align="center"><img src="../gifs/desfazer-nest.gif" width="100%" alt="Annuler l'imbrication: Ils reviennent dans le montage, et la vidéo reste identique."></p>

#### Imbriquer comme After Effects

Ils restent sur le clip, prêts à régler.

1. Clic droit sur le clip puis Imbriquer, comme d'habitude.
2. Choisissez de laisser les attributs sur le clip ou de tout déplacer.
3. Confirmez avec OK.

<p align="center"><img src="../gifs/aninhar.gif" width="100%" alt="Imbriquer comme After Effects: Ils restent sur le clip, prêts à régler."></p>

#### Dupliquer séquence et imbrication

Seule la copie change ; l'original reste tel quel.

1. Clic droit sur une imbrication, puis Dupliquer l'imbrication.
2. Le clip reste en place, avec effets et images clés.
3. Pour la séquence ouverte, utilisez le menu du panneau Montage.

<p align="center"><img src="../gifs/duplicar.gif" width="100%" alt="Dupliquer séquence et imbrication: Seule la copie change ; l'original reste tel quel."></p>

#### Aligner et répartir

Bords, centre et espacement égal entre images, en deux clics.

1. Sélectionnez les clips dans le montage et faites un clic droit.
2. Aligner et répartir : un clip s'aligne sur l'écran, plusieurs entre eux.
3. Avec des images clés, toute la trajectoire suit. Un Ctrl+Z annule.
4. Le texte aussi : il doit être visible à la tête de lecture.

<p align="center"><img src="../gifs/alinhar.gif" width="100%" alt="Aligner et répartir: Bords, centre et espacement égal entre images, en deux clics."></p>

#### Null et calques d'effets

Un Null les déplace tous, et les calques d'effets se mettent en pause.

1. Sélectionnez les clips et faites un clic droit.
2. Créer un Null de contrôle : déplacez le Null, tous suivent.
3. Mettre en pause les calques d'effets : l'aperçu s'allège. Réactivez avant d'exporter.

<p align="center"><img src="../gifs/null-e-ajuste.gif" width="100%" alt="Null et calques d'effets: Un Null les déplace tous, et les calques d'effets se mettent en pause."></p>

#### Radiographie du poids

La liste des clips et effets les plus lourds.

1. Arrêtez la vidéo et faites un clic droit sur un clip.
2. Radiographie du poids : elle chronomètre quelques images de la séquence. Quelques secondes, sans rien changer au projet.
3. Cliquez sur un clip de la liste pour y aller.
4. Le temps de chaque image est mesuré. La part de chaque clip est une estimation.

<p align="center"><img src="../gifs/raio-x.gif" width="100%" alt="Radiographie du poids: La liste des clips et effets les plus lourds."></p>

### Petits ajustements

Des choses simples qui manquent quand elles ne sont pas là.

#### Solo sur les pistes vidéo

Un **S** à côté de l'œil, comme pour l'audio : seule cette piste s'affiche. Vous pouvez en ajouter d'autres, et retirer le dernier S remet tout comme avant.

<p align="center"><img src="../gifs/solo-de-video.gif" width="100%" alt="Solo sur les pistes vidéo: Un S à côté de l'œil, comme pour l'audio : seule cette piste s'affiche. Vous pouvez en ajouter d'autres, et retirer le dernier S remet tout comme avant."></p>

#### Glisser sur les pistes

Appuyez sur le premier et glissez jusqu'au dernier.

1. Appuyez sur le bouton d'une piste et maintenez.
2. Glissez le long de la colonne : les autres suivent le premier.
3. Fonctionne avec œil, verrou, piste cible, sync, M et S.

<p align="center"><img src="../gifs/arrastar-nas-faixas.gif" width="100%" alt="Glisser sur les pistes: Appuyez sur le premier et glissez jusqu'au dernier."></p>

#### Glisser avec le bouton du milieu

Maintenez le bouton central et tirez le montage à la main.

<p align="center"><img src="../gifs/arrastar-no-meio.gif" width="100%" alt="Glisser avec le bouton du milieu: Maintenez le bouton central et tirez le montage à la main."></p>

#### Tête de lecture au clic

Cliquez sur un clip ou dans un vide, et la tête de lecture y va. Avec l'aimantation activée (S), elle se colle à la coupe la plus proche.

<p align="center"><img src="../gifs/agulha-no-clique.gif" width="100%" alt="Tête de lecture au clic: Cliquez sur un clip ou dans un vide, et la tête de lecture y va. Avec l'aimantation activée (S), elle se colle à la coupe la plus proche."></p>

#### Image par image à la molette

**Maj + molette** avec la souris sur le moniteur : chaque cran avance d'une image.

<p align="center"><img src="../gifs/quadro-a-quadro.gif" width="100%" alt="Image par image à la molette: Maj + molette avec la souris sur le moniteur : chaque cran avance d'une image."></p>

#### Montage léger

Il s'arrête avec votre main, au même endroit.

1. Activez le mod et faites défiler le montage comme d'habitude.
2. Même distance, sans l'attente.
3. La lecture vidéo ne change pas.

<p align="center"><img src="../gifs/timeline-leve.gif" width="100%" alt="Montage léger: Il s'arrête avec votre main, au même endroit."></p>

#### Couleur auto

Texte, imbrication, image, vidéo et audio, chacun sa couleur.

1. Vos imports arrivent avec la couleur de leur type.
2. Dans le montage, sélectionnez les clips et faites un clic droit.
3. Colorer par type. Choisissez les couleurs ci-dessous.

<p align="center"><img src="../gifs/cor-automatica.gif" width="100%" alt="Couleur auto: Texte, imbrication, image, vidéo et audio, chacun sa couleur."></p>

#### Icônes de piste

Une icône par piste : texte, image, vidéo, voix, musique, effet.

1. L'icône est dans l'en-tête de piste, après les boutons de Premiere.
2. En audio, le type vient du nom de la piste, du dossier ou du fichier, et de la durée.
3. En cas d'erreur, cliquez sur l'icône et choisissez. Automatique rétablit.

<p align="center"><img src="../gifs/icones-nas-faixas.gif" width="100%" alt="Icônes de piste: Une icône par piste : texte, image, vidéo, voix, musique, effet."></p>

#### Badges Parent

Chaque clip lié affiche son parent, ou son nombre d'enfants.

1. Liez les clips avec Parent comme d'habitude : les badges apparaissent seuls.
2. La chaîne, c'est l'enfant, avec le nom du parent. Les trois points, c'est le parent, avec le nombre d'enfants.
3. Même couleur, même famille. Rouge : un enfant qui a perdu son parent.

<p align="center"><img src="../gifs/selos-do-parent.gif" width="100%" alt="Badges Parent: Chaque clip lié affiche son parent, ou son nombre d'enfants."></p>

#### Mémoire légère

La mémoire revient aussitôt, et l'inactif se met en veille.

1. Activez et oubliez : rien à cliquer.
2. Les panneaux inactifs se réveillent à l'usage.
3. N'ajoute pas de RAM et ne ferme aucun programme.

<p align="center"><img src="../gifs/memoria-leve.gif" width="100%" alt="Mémoire légère: La mémoire revient aussitôt, et l'inactif se met en veille."></p>

## Bon à savoir

- Puppet et Texte animé sont livrés avec un effet vidéo, et l'installateur demande l'autorisation d'administrateur. Tout autre PC qui ouvre le projet a aussi besoin de l'effet.
- Parenting et les Badges Parent demandent Premiere 25.6 ou plus récent.
- Les expressions deviennent des images clés : la vidéo s'exporte donc à l'identique sur n'importe quel PC. Ctrl+Z ne les annule pas : retirez-les depuis le champ.
- Si un moniteur clignote, désactivez « Colorer autour de la vidéo » dans le Thème.
- Tous les détails de chaque mod sont dans le [README en portugais](../../README.md).

## D'autres auteurs

**[MultiCam Switch](https://github.com/GPiason/MultiCam-Switch)**, [GPiason (@GuiPiason)](https://x.com/GuiPiason). Vous avez enregistré le jeu, la caméra et le live dans le même MP4 ? Changez de caméra d'un clic ou d'un raccourci. C'est une extension à part, open source, qui demande Premiere 26 ou plus récent.

## Participer

Une idée, un problème, ou l'envie de créer un mod ? Écrivez en français ou en anglais. [CONTRIBUTING.md](../../CONTRIBUTING.md) · [Issues](https://github.com/CakeDev4k/primemod/issues)

## Licence

GPLv3. Ce qui vient d'autres projets est crédité dans les avis (en portugais). [LICENCA](../../LICENCA) · [AVISOS.md](../../AVISOS.md)
