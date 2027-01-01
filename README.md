<!-- Gerado por docs/idiomas/gerar.mjs: não edite aqui. -->
<p align="center"><b>English</b> · <a href="docs/idiomas/README.pt.md">Português</a> · <a href="docs/idiomas/README.es.md">Español</a> · <a href="docs/idiomas/README.fr.md">Français</a> · <a href="docs/idiomas/README.de.md">Deutsch</a> · <a href="docs/idiomas/README.it.md">Italiano</a> · <a href="docs/idiomas/README.ja.md">日本語</a> · <a href="docs/idiomas/README.ko.md">한국어</a> · <a href="docs/idiomas/README.ru.md">Русский</a> · <a href="docs/idiomas/README.zh.md">简体中文</a></p>

<p align="center"><img src="docs/icone.png" width="140" alt="PrimeMod"></p>

<h1 align="center">PrimeMod</h1>

<p align="center"><b>Small improvements for Adobe Premiere Pro, in a single panel.</b><br>
Every mod has its own switch: turn on only what you want, with Premiere open.</p>

<p align="center">
<a href="https://www.threshold-editor.com/api/primemod/download?os=windows"><img src="docs/download-windows.svg" height="52" alt="Download for Windows"></a>
<a href="https://www.threshold-editor.com/api/primemod/download?os=mac"><img src="docs/download-mac.svg" height="52" alt="Download for Mac"></a>
</p>

<p align="center"><sub>The Mac version has only some of the mods, and nobody has tested it in a real Premiere on a Mac yet.</sub></p>

> [!WARNING]
> **Prototype.** The mods hook into Premiere while it runs. Work on a copy of your project.
> Premiere 2020 (14.9) or newer. Tested on 2020, 2024, 2026 and 2027; the other versions should work, but nobody has tested them.
> This project is not made, supported or approved by Adobe.

## Install

1. Close Premiere and open the installer. Windows shows "Unknown publisher"; with Smart App Control on, it blocks the installer.
2. Click the install all button, or choose the mods one by one.
3. In Premiere, open **Window > Extensions > PrimeMod** and turn on what you want. No restart needed.

<p align="center"><img src="docs/painel.png" width="100%" alt="PrimeMod"></p>

## The app

<p align="center"><img src="docs/app.png" width="80%" alt="The PrimeMod app: the mods on the left, each with its own switch, and on the right the animation that shows what the selected mod does"></p>

This is where you install, update and remove the mods. The animation shows each one before you choose, and you can turn them on and off here too.

## What each mod does

From the most useful to the simplest. The animations are drawings that explain each feature, not recordings of Premiere, and their captions are in Portuguese. When a step says "below" or "above", it means the mod's options in the PrimeMod panel.

### Highlights

What changes the way you animate and edit.

#### Curves

Drag the handles and watch the rhythm change.

1. Select a clip with keyframes.
2. In Effect Controls, click the curve button or press F1.
3. Drag the handles. Ctrl+Z undoes one change at a time.

<p align="center"><img src="docs/gifs/curvas.gif" width="100%" alt="Curves: Drag the handles and watch the rhythm change."></p>

#### Animated Text

Presets that animate letter by letter, with keyframes.

1. Click the T icon on the Text row in Effect Controls, or right-click in the timeline.
2. Choose an In, an Out or a Loop. Under Bounce, add some spring to the landing.
3. Curve the In and Out keyframes and every letter follows it. The other settings are in Text Motion.
4. Switching presets keeps the timing you set.

<p align="center"><img src="docs/gifs/texto-animado.gif" width="100%" alt="Animated Text: Presets that animate letter by letter, with keyframes."></p>

#### Puppet

Pins on the image, and each part moves on its own.

1. Choose a clip and press the pin, below Premiere's Tools.
2. In the monitor, click parts of the image: each click adds a pin.
3. Drag a pin and the image bends. The others hold the rest in place.
4. Alt + click removes a pin. Esc turns the tool off.

<p align="center"><img src="docs/gifs/puppet.gif" width="100%" alt="Puppet: Pins on the image, and each part moves on its own."></p>

#### Parenting

Drag the cord to the parent and it follows.

1. Install the Parenting recorder and turn on Curves.
2. In the graph, drag the cord from the Parent row to the parent clip.
3. Release undoes the link.

<p align="center"><img src="docs/gifs/parenting.gif" width="100%" alt="Parenting: Drag the cord to the parent and it follows."></p>

#### Expressions

One line of text shakes, loops or spins any property.

1. In Effect Controls, hold Alt and click the property's stopwatch.
2. Type the expression or pick one from Presets. Ctrl + Enter applies.
3. The red = marks the row: click it to change or remove. Ctrl+Z does not undo it.
4. The expression's keyframes look half transparent. Change yours and it rebuilds itself.

<p align="center"><img src="docs/gifs/expressoes.gif" width="100%" alt="Expressions: One line of text shakes, loops or spins any property."></p>

#### Theme

A ready-made palette or your own, everywhere.

1. Turn on Theme in the PrimeMod panel.
2. Choose a palette.
3. Want another color? Build your own, color by color.

<p align="center"><img src="docs/gifs/tema.gif" width="100%" alt="Theme: A ready-made palette or your own, everywhere."></p>

#### Smooth Timeline

The timeline glides into place.

1. Scroll or zoom the timeline as usual.
2. In Motion, choose how it starts and stops.
3. If it feels slow, lower the Duration.

<p align="center"><img src="docs/gifs/timeline-suave.gif" width="100%" alt="Smooth Timeline: The timeline glides into place."></p>

#### Menus

With icons, short, grouped or in columns.

1. Right-click a clip, as usual.
2. Choose above how it is arranged. No option is lost: what is not in sight is under More or in its group.
3. The other right-click menus get the look and the icons, in their usual order.
4. The menus at the top (File, Edit...) get the same look, with everything in its usual place.

<p align="center"><img src="docs/gifs/menus.gif" width="100%" alt="Menus: With icons, short, grouped or in columns."></p>

### To edit faster

What saves you clicks every day.

#### Hover Thumbnail

Rest the mouse and the frame appears, playhead untouched.

1. Rest the mouse over a timeline clip.
2. The frame at that point appears, as in the monitor.
3. Move the mouse and it goes away. Corners, frame, shadow and time are set below.

<p align="center"><img src="docs/gifs/miniatura.gif" width="100%" alt="Hover Thumbnail: Rest the mouse and the frame appears, playhead untouched."></p>

#### Minimap

The whole sequence in one strip, and one click takes you there.

1. The strip sits above the timeline ruler.
2. Click anywhere to take the playhead there.
3. The light area is what is on screen, with the visible tracks. Drag it to scroll.

<p align="center"><img src="docs/gifs/minimapa.gif" width="100%" alt="Minimap: The whole sequence in one strip, and one click takes you there."></p>

#### J-Cut and L-Cut

Only the video, or only the sound, moves over its neighbor.

1. Alt + click a clip to pick only the video or only the sound; Alt + Shift + click adds its neighbor.
2. Drag the cut between the two.
3. The animation at the start of the clip follows the cut.

<p align="center"><img src="docs/gifs/jl-cut.gif" width="100%" alt="J-Cut and L-Cut: Only the video, or only the sound, moves over its neighbor."></p>

#### Wheel Zoom

Just turn the wheel: the zoom goes to where the mouse is. **Alt + wheel** now scrolls the timeline.

<p align="center"><img src="docs/gifs/zoom-na-roda.gif" width="100%" alt="Wheel Zoom: Just turn the wheel: the zoom goes to where the mouse is. Alt + wheel now scrolls the timeline."></p>

#### Keep Playing

The playhead jumps there and the video goes on.

1. Press play.
2. Click the timeline or the ruler: the video goes on from there.
3. To stop, press space as usual.

<p align="center"><img src="docs/gifs/tocar-sem-parar.gif" width="100%" alt="Keep Playing: The playhead jumps there and the video goes on."></p>

#### Insert in Timeline

Right-click the empty spot, and it appears there.

1. Right-click an empty spot in the timeline, between clips or after them.
2. Create Here: adjustment layer, null, color, text or a new sequence.
3. Import Here: what you copied, recent downloads, recently used items or a file from your PC.
4. It lands at the time and track you clicked. Nothing is erased: in a small gap, it takes the size of the gap.

<p align="center"><img src="docs/gifs/inserir.gif" width="100%" alt="Insert in Timeline: Right-click the empty spot, and it appears there."></p>

#### Paste Files

Ctrl + V, and it is in the timeline.

1. Copy an image from the browser, a screenshot or files from a folder.
2. Click the timeline and press Ctrl + V.
3. It lands at the playhead, on the first free track: nothing is erased.
4. The image is stored in the PrimeMod folder, next to the project.

<p align="center"><img src="docs/gifs/colar-arquivos.gif" width="100%" alt="Paste Files: Ctrl + V, and it is in the timeline."></p>

#### Unnest

They return to the timeline, and the video stays the same.

1. Right-click a nest and choose Unnest.
2. The clips take its place, with motion, effects and volume.
3. The nest stays in the project. Ctrl+Z brings it back.

<p align="center"><img src="docs/gifs/desfazer-nest.gif" width="100%" alt="Unnest: They return to the timeline, and the video stays the same."></p>

#### Nest like After Effects

They stay on the clip, ready to adjust.

1. Right-click the clip and Nest, as usual.
2. Choose to leave attributes on the clip or move everything.
3. Confirm with OK.

<p align="center"><img src="docs/gifs/aninhar.gif" width="100%" alt="Nest like After Effects: They stay on the clip, ready to adjust."></p>

#### Duplicate Sequence and Nest

Only the copy changes; the original stays.

1. Right-click a nest and Duplicate Nest.
2. The clip stays in place, with effects and keyframes.
3. For the open sequence, use the timeline panel menu.

<p align="center"><img src="docs/gifs/duplicar.gif" width="100%" alt="Duplicate Sequence and Nest: Only the copy changes; the original stays."></p>

#### Align and Distribute

Edges, center and even spacing between images, in two clicks.

1. Select the clips in the timeline and right-click.
2. Align and Distribute: one clip aligns to the screen, several to each other.
3. With keyframes, the whole path moves along. One Ctrl+Z undoes it.
4. Text too: it must be visible at the playhead.

<p align="center"><img src="docs/gifs/alinhar.gif" width="100%" alt="Align and Distribute: Edges, center and even spacing between images, in two clicks."></p>

#### Null and Adjustment Layers

One null moves them all, and adjustment layers pause.

1. Select the clips and right-click.
2. Create Control Null: move the null and they all follow.
3. Pause Adjustment Layers: the preview gets lighter. Resume before exporting.

<p align="center"><img src="docs/gifs/null-e-ajuste.gif" width="100%" alt="Null and Adjustment Layers: One null moves them all, and adjustment layers pause."></p>

#### Weight X-Ray

A list of the heaviest clips and effects.

1. Stop the video and right-click any clip.
2. Weight X-Ray: it times some frames of the sequence. It takes a few seconds, and nothing in the project changes.
3. Click a clip in the list to go to it.
4. Each frame's time is measured. Each clip's share is an estimate.

<p align="center"><img src="docs/gifs/raio-x.gif" width="100%" alt="Weight X-Ray: A list of the heaviest clips and effects."></p>

### Small touches

Simple things you miss when they are not there.

#### Solo on video tracks

An **S** next to the eye, as in audio: it shows only that track. You can add others, and removing the last S restores everything.

<p align="center"><img src="docs/gifs/solo-de-video.gif" width="100%" alt="Solo on video tracks: An S next to the eye, as in audio: it shows only that track. You can add others, and removing the last S restores everything."></p>

#### Drag Across Tracks

Press the first and drag to the last.

1. Press a track's button and hold.
2. Drag along the column: the others match the first.
3. Works for eye, lock, target track, sync, M and S.

<p align="center"><img src="docs/gifs/arrastar-nas-faixas.gif" width="100%" alt="Drag Across Tracks: Press the first and drag to the last."></p>

#### Drag with the middle button

Hold the middle button and pull the timeline by hand.

<p align="center"><img src="docs/gifs/arrastar-no-meio.gif" width="100%" alt="Drag with the middle button: Hold the middle button and pull the timeline by hand."></p>

#### Playhead jumps to the click

Click a clip or an empty spot and the playhead goes there. With timeline snapping on (S), it sticks to the nearest cut.

<p align="center"><img src="docs/gifs/agulha-no-clique.gif" width="100%" alt="Playhead jumps to the click: Click a clip or an empty spot and the playhead goes there. With timeline snapping on (S), it sticks to the nearest cut."></p>

#### Frame by Frame with the Wheel

**Shift + wheel** with the mouse over the monitor: each turn moves one frame.

<p align="center"><img src="docs/gifs/quadro-a-quadro.gif" width="100%" alt="Frame by Frame with the Wheel: Shift + wheel with the mouse over the monitor: each turn moves one frame."></p>

#### Light Timeline

It stops with your hand, in the same place.

1. Turn on the mod and scroll the timeline as usual.
2. The distance is the same, only the wait is gone.
3. Video playback does not change.

<p align="center"><img src="docs/gifs/timeline-leve.gif" width="100%" alt="Light Timeline: It stops with your hand, in the same place."></p>

#### Auto Color

Text, nest, image, video and audio, each with its color.

1. What you import enters with its type's color.
2. In the timeline, select the clips and right-click.
3. Color by Type. Choose the colors below.

<p align="center"><img src="docs/gifs/cor-automatica.gif" width="100%" alt="Auto Color: Text, nest, image, video and audio, each with its color."></p>

#### Track Icons

An icon on every track: text, image, video, voice, music, effect.

1. The icon sits in the track header, after Premiere's buttons.
2. For audio, the type comes from the track, folder or file name, and the duration.
3. If it is wrong, click the icon and choose. Automatic goes back.

<p align="center"><img src="docs/gifs/icones-nas-faixas.gif" width="100%" alt="Track Icons: An icon on every track: text, image, video, voice, music, effect."></p>

#### Parent Badges

Every linked clip shows its parent, or how many children it has.

1. Link clips with Parent as usual: the badges appear on their own.
2. The chain is the child, with its parent's name. The three dots are the parent, with the number of children.
3. Same color, same family. Red is a child that lost its parent.

<p align="center"><img src="docs/gifs/selos-do-parent.gif" width="100%" alt="Parent Badges: Every linked clip shows its parent, or how many children it has."></p>

#### Light Memory

Memory comes back at once, and idle parts go to sleep.

1. Turn it on and forget it: nothing to click.
2. Idle panels wake up on their own when used.
3. Does not add RAM or close programs.

<p align="center"><img src="docs/gifs/memoria-leve.gif" width="100%" alt="Light Memory: Memory comes back at once, and idle parts go to sleep."></p>

## Good to know

- Puppet and Animated Text come with a video effect, and the installer asks for administrator permission. Any other PC that opens the project needs the effect too.
- Parenting and Parent Badges need Premiere 25.6 or newer.
- Expressions become keyframes, so the video exports the same on any PC. Ctrl+Z does not undo them: use Remove in the field.
- If a monitor flickers, turn off "Color around the video" in the Theme.
- The full details of each mod are in the [Portuguese README](docs/idiomas/README.pt.md).

## By other authors

**[MultiCam Switch](https://github.com/GPiason/MultiCam-Switch)**, [GPiason (@GuiPiason)](https://x.com/GuiPiason). Recorded gameplay, camera and stream in one MP4? Switch cameras with a click or a shortcut. It is a separate open source extension and needs Premiere 26 or newer.

## Take part

Have an idea, found a problem or want to make a mod? Messages in English are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) · [Issues](https://github.com/CakeDev4k/primemod/issues)

## For developers

- [LEIA.md](LEIA.md): how it works, how to build, how to test and what is still unproven (in Portuguese).
- [mods/LEIA.md](mods/LEIA.md): how to make a new mod (in Portuguese). It starts with `node novo-mod.mjs "Mod name"`.

## License

GPLv3. What comes from other projects is credited in the notices (in Portuguese). [LICENCA](LICENCA) · [AVISOS.md](AVISOS.md)

### Inspired by

- [Better Premiere](https://plugins.noaeditor.pro/), by [noa (@noaeditor)](https://x.com/noaeditor)
- [Zen Mods](https://zengane.gumroad.com/l/zenmods), by [Zengane (@Zengane_)](https://x.com/Zengane_)
