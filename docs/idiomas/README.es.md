<!-- Gerado por docs/idiomas/gerar.mjs: não edite aqui. -->
<p align="center"><a href="../../README.md">Português</a> · <a href="../../docs/idiomas/README.en.md">English</a> · <b>Español</b> · <a href="../../docs/idiomas/README.fr.md">Français</a> · <a href="../../docs/idiomas/README.de.md">Deutsch</a> · <a href="../../docs/idiomas/README.it.md">Italiano</a> · <a href="../../docs/idiomas/README.ja.md">日本語</a> · <a href="../../docs/idiomas/README.ko.md">한국어</a> · <a href="../../docs/idiomas/README.ru.md">Русский</a> · <a href="../../docs/idiomas/README.zh.md">简体中文</a></p>

<p align="center"><img src="../icone.png" width="140" alt="PrimeMod"></p>

<h1 align="center">PrimeMod</h1>

<p align="center"><b>Pequeñas mejoras para Adobe Premiere Pro, en un solo panel.</b><br>
Cada mod tiene su interruptor: activa solo lo que quieras, con Premiere abierto.</p>

<p align="center">
<a href="https://www.threshold-editor.com/api/primemod/download?os=windows"><b>⬇ Descargar · Windows (.exe)</b></a>
&nbsp;&nbsp;|&nbsp;&nbsp;
<a href="https://www.threshold-editor.com/api/primemod/download?os=mac"><b>⬇ Descargar · Mac (.dmg)</b></a>
</p>

<p align="center"><sub>La versión para Mac trae solo una parte de los mods, y nadie la ha probado todavía en un Premiere de Mac.</sub></p>

> [!WARNING]
> **Prototipo.** Los mods entran en Premiere mientras funciona. Trabaja en una copia de tu proyecto.
> Premiere 2020 (14.9) o posterior. Probado en 2020, 2024, 2026 y 2027; las demás versiones deberían funcionar, pero nadie las ha probado.
> Este proyecto no está hecho, respaldado ni aprobado por Adobe.

## Instalar

1. Cierra Premiere y abre el instalador. Windows muestra "Editor desconocido"; con el Control inteligente de aplicaciones activado, bloquea el instalador.
2. Haz clic en el botón de instalar todo, o elige los mods uno por uno.
3. En Premiere, abre **Window > Extensions > PrimeMod** y activa lo que quieras. No hace falta reiniciar.

<p align="center"><img src="../painel.png" width="100%" alt="PrimeMod"></p>

## Qué hace cada mod

Del más útil al más sencillo. Las animaciones son dibujos que explican cada función, no grabaciones de Premiere, y sus textos están en portugués. Cuando un paso dice "abajo" o "arriba", se refiere a las opciones del mod en el panel de PrimeMod.

### Lo más destacado

Lo que cambia la forma de animar y de editar.

#### Curvas

Arrastras los manejadores y ves cambiar el ritmo.

1. Selecciona un clip con fotogramas clave.
2. En Effect Controls, haz clic en el botón de curva o pulsa F1.
3. Arrastra los manejadores. Ctrl+Z deshace un cambio a la vez.

<p align="center"><img src="../gifs/curvas.gif" width="100%" alt="Curvas: Arrastras los manejadores y ves cambiar el ritmo."></p>

#### Texto animado

Ajustes que animan letra por letra, con fotogramas clave.

1. Haz clic en el icono T, en la fila Texto de Controles de efectos, o clic derecho en la línea de tiempo.
2. Elige una entrada, una salida o un movimiento continuo. En Rebote, dale impulso a la llegada.
3. Dale curva a los fotogramas clave In y Out y cada letra la sigue. Los demás ajustes están en Text Motion.
4. Cambiar de ajuste conserva el tiempo que ya definiste.

<p align="center"><img src="../gifs/texto-animado.gif" width="100%" alt="Texto animado: Ajustes que animan letra por letra, con fotogramas clave."></p>

#### Puppet

Pines en la imagen, y cada parte se mueve sola.

1. Elige un clip y pulsa el alfiler, debajo de las Herramientas de Premiere.
2. En el monitor, haz clic en las partes de la imagen: cada clic pone un pin.
3. Arrastra un pin y la imagen se dobla. Los otros sujetan el resto en su sitio.
4. Alt + clic quita un pin. Esc apaga la herramienta.

<p align="center"><img src="../gifs/puppet.gif" width="100%" alt="Puppet: Pines en la imagen, y cada parte se mueve sola."></p>

#### Parenting

Arrastra la cuerda hasta el padre y lo sigue.

1. Instala el Grabador de Parenting y activa Curvas.
2. En el gráfico, arrastra la cuerda de la línea Parent hasta el clip padre.
3. Soltar deshace la unión.

<p align="center"><img src="../gifs/parenting.gif" width="100%" alt="Parenting: Arrastra la cuerda hasta el padre y lo sigue."></p>

#### Expresiones

Una línea de texto hace temblar, repetir o girar cualquier propiedad.

1. En Effect Controls, mantén Alt y haz clic en el cronómetro de la propiedad.
2. Escribe la expresión o elige una en Listas. Ctrl + Intro aplica.
3. El = rojo marca la línea: haz clic en él para cambiar o quitar. Ctrl+Z no lo deshace.
4. Los fotogramas clave de la expresión quedan medio transparentes. Toca los tuyos y se rehace.

<p align="center"><img src="../gifs/expressoes.gif" width="100%" alt="Expresiones: Una línea de texto hace temblar, repetir o girar cualquier propiedad."></p>

#### Tema

Una paleta lista o la tuya, en todo.

1. Activa el Tema en el panel PrimeMod.
2. Elige una paleta.
3. ¿Quieres otro color? Crea el tuyo, color a color.

<p align="center"><img src="../gifs/tema.gif" width="100%" alt="Tema: Una paleta lista o la tuya, en todo."></p>

#### Línea de tiempo suave

La línea de tiempo se desliza hasta su sitio.

1. Desplaza o haz zoom en la línea de tiempo, como siempre.
2. En Movimiento, elige cómo arranca y se detiene.
3. Si parece lenta, reduce la Duración.

<p align="center"><img src="../gifs/timeline-suave.gif" width="100%" alt="Línea de tiempo suave: La línea de tiempo se desliza hasta su sitio."></p>

#### Menús

Con iconos, resumido, en grupos o en columnas.

1. Haz clic derecho en un clip, como siempre.
2. Elige aquí arriba cómo se ordena. No se pierde ninguna opción: lo que no está a la vista queda en Más o en su grupo.
3. Los otros menús de clic derecho reciben el aspecto y los iconos, en el orden de siempre.
4. Los menús de arriba (File, Edit...) reciben el mismo aspecto, con todo en su lugar de siempre.

<p align="center"><img src="../gifs/menus.gif" width="100%" alt="Menús: Con iconos, resumido, en grupos o en columnas."></p>

### Para editar más rápido

Lo que te ahorra clics todos los días.

#### Miniatura al pasar el ratón

Detén el ratón y aparece el fotograma, con el cabezal en su sitio.

1. Detén el ratón sobre un clip de la línea de tiempo.
2. Aparece el fotograma de ese punto, como en el monitor.
3. Mueves el ratón y desaparece. Esquinas, marco, sombra y tiempo se eligen aquí abajo.

<p align="center"><img src="../gifs/miniatura.gif" width="100%" alt="Miniatura al pasar el ratón: Detén el ratón y aparece el fotograma, con el cabezal en su sitio."></p>

#### Minimapa

Toda la secuencia en una franja, y un clic te lleva allí.

1. La franja está sobre la regla de la línea de tiempo.
2. Haz clic en cualquier punto para llevar el cabezal allí.
3. El área clara es lo que está en pantalla, con las pistas a la vista. Arrástrala para desplazarte.

<p align="center"><img src="../gifs/minimapa.gif" width="100%" alt="Minimapa: Toda la secuencia en una franja, y un clic te lleva allí."></p>

#### J-Cut y L-Cut

Solo el vídeo, o solo el sonido, pasa por encima del vecino.

1. Alt + clic en un clip elige solo el vídeo o solo el sonido; Alt + Mayús + clic suma el vecino.
2. Arrastra el corte entre los dos.
3. La animación del inicio del clip acompaña al corte.

<p align="center"><img src="../gifs/jl-cut.gif" width="100%" alt="J-Cut y L-Cut: Solo el vídeo, o solo el sonido, pasa por encima del vecino."></p>

#### Zoom con la rueda

Solo gira la rueda: el zoom va a donde está el ratón. **Alt + rueda** pasa a recorrer la línea de tiempo.

<p align="center"><img src="../gifs/zoom-na-roda.gif" width="100%" alt="Zoom con la rueda: Solo gira la rueda: el zoom va a donde está el ratón. Alt + rueda pasa a recorrer la línea de tiempo."></p>

#### Reproducir sin parar

El cabezal salta al punto y el vídeo continúa.

1. Dale a reproducir.
2. Haz clic en la línea de tiempo o en la regla: el vídeo sigue desde allí.
3. Para detener, espacio, como siempre.

<p align="center"><img src="../gifs/tocar-sem-parar.gif" width="100%" alt="Reproducir sin parar: El cabezal salta al punto y el vídeo continúa."></p>

#### Insertar en la línea de tiempo

Clic derecho en el espacio vacío, y aparece ahí.

1. Haz clic derecho en un espacio vacío de la línea de tiempo, entre los clips o después de ellos.
2. Crear aquí: capa de ajuste, nulo, color, texto o una secuencia nueva.
3. Importar aquí: lo que copiaste, las últimas descargas, los últimos usados o un archivo del PC.
4. Entra en el tiempo y la pista del clic. No se borra nada: en un hueco pequeño, toma su tamaño.

<p align="center"><img src="../gifs/inserir.gif" width="100%" alt="Insertar en la línea de tiempo: Clic derecho en el espacio vacío, y aparece ahí."></p>

#### Pegar archivos

Ctrl + V, y ya está en la línea de tiempo.

1. Copia una imagen del navegador, una captura o archivos de una carpeta.
2. Haz clic en la línea de tiempo y pulsa Ctrl + V.
3. Entra en el cabezal, en la primera pista libre: no se borra nada.
4. La imagen queda guardada en la carpeta PrimeMod, junto al proyecto.

<p align="center"><img src="../gifs/colar-arquivos.gif" width="100%" alt="Pegar archivos: Ctrl + V, y ya está en la línea de tiempo."></p>

#### Deshacer anidamiento

Vuelven a la línea de tiempo, y el vídeo sigue igual.

1. Clic derecho en un anidamiento y Deshacer anidamiento.
2. Los clips ocupan su lugar, con movimiento, efectos y volumen.
3. El anidamiento sigue en el proyecto. Ctrl+Z lo trae de vuelta.

<p align="center"><img src="../gifs/desfazer-nest.gif" width="100%" alt="Deshacer anidamiento: Vuelven a la línea de tiempo, y el vídeo sigue igual."></p>

#### Anidar como en After Effects

Siguen en el clip, listos para ajustar.

1. Clic derecho en el clip y Nest, como siempre.
2. Elige dejar los atributos en el clip o mover todo.
3. Confirma con OK.

<p align="center"><img src="../gifs/aninhar.gif" width="100%" alt="Anidar como en After Effects: Siguen en el clip, listos para ajustar."></p>

#### Duplicar secuencia y anidamiento

Solo cambia la copia; el original queda como estaba.

1. Clic derecho en un anidamiento y Duplicar anidamiento.
2. El clip queda en su sitio, con efectos y fotogramas clave.
3. Para la secuencia abierta, usa el menú del panel de la línea de tiempo.

<p align="center"><img src="../gifs/duplicar.gif" width="100%" alt="Duplicar secuencia y anidamiento: Solo cambia la copia; el original queda como estaba."></p>

#### Alinear y distribuir

Bordes, centro y el mismo espacio entre las imágenes, en dos clics.

1. Selecciona los clips en la línea de tiempo y haz clic derecho.
2. Alinear y distribuir: un clip se alinea con la pantalla, varios entre ellos.
3. Con fotogramas clave, todo el recorrido se mueve junto. Un Ctrl+Z lo deshace.
4. Texto también: debe verse en el cabezal.

<p align="center"><img src="../gifs/alinhar.gif" width="100%" alt="Alinear y distribuir: Bordes, centro y el mismo espacio entre las imágenes, en dos clics."></p>

#### Null y capas de ajuste

Un null los mueve todos, y las capas de ajuste se pausan.

1. Selecciona los clips y haz clic derecho.
2. Crear nulo de control: mueve el null y todos lo siguen.
3. Pausar capas de ajuste: la vista previa se aligera. Reactívalas antes de exportar.

<p align="center"><img src="../gifs/null-e-ajuste.gif" width="100%" alt="Null y capas de ajuste: Un null los mueve todos, y las capas de ajuste se pausan."></p>

#### Rayos X del peso

Una lista de los clips y efectos que más pesan.

1. Detén el vídeo y haz clic derecho en cualquier clip.
2. Rayos X del peso: cronometra algunos fotogramas de la secuencia. Tarda unos segundos, y nada del proyecto cambia.
3. Haz clic en un clip de la lista para ir a él.
4. El tiempo de cada fotograma se mide. Cuánto es de cada clip es una estimación.

<p align="center"><img src="../gifs/raio-x.gif" width="100%" alt="Rayos X del peso: Una lista de los clips y efectos que más pesan."></p>

### Pequeños ajustes

Cosas sencillas que se echan de menos cuando no están.

#### Solo en las pistas de vídeo

Una **S** junto al ojo, como en el audio: muestra solo esa pista. Puedes sumar otras, y al quitar la última S todo vuelve a como estaba.

<p align="center"><img src="../gifs/solo-de-video.gif" width="100%" alt="Solo en las pistas de vídeo: Una S junto al ojo, como en el audio: muestra solo esa pista. Puedes sumar otras, y al quitar la última S todo vuelve a como estaba."></p>

#### Arrastrar en las pistas

Pulsa el primero y arrastra hasta el último.

1. Pulsa el botón de una pista y mantén.
2. Arrastra por la columna: las otras quedan iguales a la primera.
3. Vale para ojo, candado, pista de destino, sync, M y S.

<p align="center"><img src="../gifs/arrastar-nas-faixas.gif" width="100%" alt="Arrastrar en las pistas: Pulsa el primero y arrastra hasta el último."></p>

#### Arrastrar con el botón central

Mantén pulsado el botón central y arrastra la línea de tiempo con la mano.

<p align="center"><img src="../gifs/arrastar-no-meio.gif" width="100%" alt="Arrastrar con el botón central: Mantén pulsado el botón central y arrastra la línea de tiempo con la mano."></p>

#### El cursor va donde haces clic

Haz clic en un clip o en un hueco y el cabezal va hasta allí. Con el ajuste de la línea de tiempo activado (S), se pega al corte más cercano.

<p align="center"><img src="../gifs/agulha-no-clique.gif" width="100%" alt="El cursor va donde haces clic: Haz clic en un clip o en un hueco y el cabezal va hasta allí. Con el ajuste de la línea de tiempo activado (S), se pega al corte más cercano."></p>

#### Fotograma a fotograma con la rueda

**Shift + rueda** con el ratón sobre el monitor: cada giro avanza un fotograma.

<p align="center"><img src="../gifs/quadro-a-quadro.gif" width="100%" alt="Fotograma a fotograma con la rueda: Shift + rueda con el ratón sobre el monitor: cada giro avanza un fotograma."></p>

#### Línea de tiempo ligera

Se detiene con tu mano, en el mismo sitio.

1. Activa el mod y desplaza la línea de tiempo como siempre.
2. La distancia es la misma, solo desaparece la espera.
3. La reproducción del vídeo no cambia.

<p align="center"><img src="../gifs/timeline-leve.gif" width="100%" alt="Línea de tiempo ligera: Se detiene con tu mano, en el mismo sitio."></p>

#### Color automático

Texto, anidamiento, imagen, vídeo y audio, cada uno con su color.

1. Lo que importes entra con el color del tipo.
2. En la línea de tiempo, selecciona los clips y haz clic derecho.
3. Colorear por tipo. Elige los colores aquí abajo.

<p align="center"><img src="../gifs/cor-automatica.gif" width="100%" alt="Color automático: Texto, anidamiento, imagen, vídeo y audio, cada uno con su color."></p>

#### Iconos en las pistas

Un icono en cada pista: texto, imagen, vídeo, voz, música, efecto.

1. El icono está en la cabecera de la pista, tras los botones de Premiere.
2. En el audio, el tipo lo dice el nombre de la pista, de la carpeta o del archivo, y la duración.
3. Si falla, haz clic en el icono y elige. Automático vuelve a lo que era.

<p align="center"><img src="../gifs/icones-nas-faixas.gif" width="100%" alt="Iconos en las pistas: Un icono en cada pista: texto, imagen, vídeo, voz, música, efecto."></p>

#### Etiquetas del Parent

Cada clip unido muestra su padre, o cuántos hijos tiene.

1. Une los clips con el Parent, como siempre: las etiquetas aparecen solas.
2. La cadena es el hijo, con el nombre del padre. Los tres puntos son el padre, con el número de hijos.
3. El mismo color es la misma familia. Rojo es un hijo que perdió al padre.

<p align="center"><img src="../gifs/selos-do-parent.gif" width="100%" alt="Etiquetas del Parent: Cada clip unido muestra su padre, o cuántos hijos tiene."></p>

#### Memoria ligera

La memoria vuelve al momento, y lo que está parado se duerme.

1. Actívalo y olvídate: no hay nada que pulsar.
2. Los paneles parados se despiertan solos cuando los usas.
3. No aumenta la RAM del PC ni cierra programas.

<p align="center"><img src="../gifs/memoria-leve.gif" width="100%" alt="Memoria ligera: La memoria vuelve al momento, y lo que está parado se duerme."></p>

## Conviene saber

- Puppet y Texto animado traen un efecto de vídeo, y el instalador pide permiso de administrador. Otro PC que abra el proyecto también necesita el efecto.
- Parenting y las Etiquetas del Parent necesitan Premiere 25.6 o posterior.
- Las expresiones se convierten en fotogramas clave, así que el vídeo se exporta igual en cualquier PC. Ctrl+Z no las deshace: quítalas desde el propio campo.
- Si un monitor parpadea, desactiva "Pintar alrededor del vídeo" en el Tema.
- Todos los detalles de cada mod están en el [README en portugués](../../README.md).

## De otros autores

**[MultiCam Switch](https://github.com/GPiason/MultiCam-Switch)**, [GPiason (@GuiPiason)](https://x.com/GuiPiason). ¿Grabaste juego, cámara y directo en el mismo MP4? Cambia de cámara con un clic o un atajo. Es una extensión aparte, de código abierto, y necesita Premiere 26 o posterior.

## Participa

¿Tienes una idea, encontraste un problema o quieres hacer un mod? Puedes escribir en español. [CONTRIBUTING.md](../../CONTRIBUTING.md) · [Issues](https://github.com/CakeDev4k/primemod/issues)

## Licencia

GPLv3. Lo que viene de otros proyectos está acreditado en los avisos (en portugués). [LICENCA](../../LICENCA) · [AVISOS.md](../../AVISOS.md)
