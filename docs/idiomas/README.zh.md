<!-- Gerado por docs/idiomas/gerar.mjs: não edite aqui. -->
<p align="center"><a href="../../README.md">Português</a> · <a href="../../docs/idiomas/README.en.md">English</a> · <a href="../../docs/idiomas/README.es.md">Español</a> · <a href="../../docs/idiomas/README.fr.md">Français</a> · <a href="../../docs/idiomas/README.de.md">Deutsch</a> · <a href="../../docs/idiomas/README.it.md">Italiano</a> · <a href="../../docs/idiomas/README.ja.md">日本語</a> · <a href="../../docs/idiomas/README.ko.md">한국어</a> · <a href="../../docs/idiomas/README.ru.md">Русский</a> · <b>简体中文</b></p>

<p align="center"><img src="../icone.png" width="140" alt="PrimeMod"></p>

<h1 align="center">PrimeMod</h1>

<p align="center"><b>为 Adobe Premiere Pro 带来的小改进，集中在一个面板里。</b><br>
每个模组都有自己的开关：无需关闭 Premiere，只开启你想要的。</p>

<p align="center">
<a href="https://www.threshold-editor.com/api/primemod/download?os=windows"><b>⬇ 下载 · Windows (.exe)</b></a>
&nbsp;&nbsp;|&nbsp;&nbsp;
<a href="https://www.threshold-editor.com/api/primemod/download?os=mac"><b>⬇ 下载 · Mac (.dmg)</b></a>
</p>

<p align="center"><sub>Mac 版只包含部分模组，目前还没有人在真正的 Mac 版 Premiere 中测试过。</sub></p>

> [!WARNING]
> **这是原型。** 模组会在 Premiere 运行时介入其中。请使用项目的副本进行工作。
> 需要 Premiere 2020 (14.9) 或更高版本。已在 2020、2024、2026 和 2027 上测试；其他版本应该可用，但没有人测试过。
> 本项目并非由 Adobe 制作、支持或认可。

## 安装

1. 关闭 Premiere，然后打开安装程序。Windows 会显示"未知发布者"；如果开启了智能应用控制，安装程序会被拦截。
2. 点击全部安装按钮，或逐个选择模组。
3. 在 Premiere 中打开 **Window > Extensions > PrimeMod**，开启你想要的功能。无需重启。

<p align="center"><img src="../painel.png" width="100%" alt="PrimeMod"></p>

## 每个模组的作用

从最实用到最简单。动画是用来说明功能的示意图，不是 Premiere 的录屏，其中的文字为葡萄牙语。步骤中的"下方"或"上方"指 PrimeMod 面板里该模组的选项。

### 亮点

改变你做动画和剪辑的方式。

#### 曲线

拖动手柄，看节奏随之变化。

1. 选择带关键帧的剪辑。
2. 在"效果控件"中点击曲线按钮或按 F1。
3. 拖动手柄。Ctrl+Z 一次撤销一处更改。

<p align="center"><img src="../gifs/curvas.gif" width="100%" alt="曲线: 拖动手柄，看节奏随之变化。"></p>

#### 文字动画

逐字动画预设，带关键帧。

1. 点击“效果控件”中“文本”行的T图标，或在时间轴上右键单击。
2. 选择入场、出场或循环动画。在“弹跳”中为落位添加弹性。
3. 给 In 和 Out 关键帧加曲线，每个字都会沿曲线运动。其他设置在 Text Motion 中。
4. 切换预设会保留你已调好的时间。

<p align="center"><img src="../gifs/texto-animado.gif" width="100%" alt="文字动画: 逐字动画预设，带关键帧。"></p>

#### Puppet

在画面上打控点，各部分独立运动。

1. 选择剪辑，按 Premiere 工具面板下方的图钉。
2. 在监视器中点击画面各部位：每点一下添加一个控点。
3. 拖动一个控点，画面弯曲，其余控点固定住其他部分。
4. Alt + 点击删除控点。Esc 关闭工具。

<p align="center"><img src="../gifs/puppet.gif" width="100%" alt="Puppet: 在画面上打控点，各部分独立运动。"></p>

#### Parenting

把绳子拖到父级上，它就跟着走。

1. 安装 Parenting 记录器并开启"曲线"。
2. 在曲线图中，从 Parent 行把绳子拖到父级剪辑。
3. "解除"即取消链接。

<p align="center"><img src="../gifs/parenting.gif" width="100%" alt="Parenting: 把绳子拖到父级上，它就跟着走。"></p>

#### 表达式

一行文字即可让任意属性抖动、循环或旋转。

1. 在"效果控件"中按住 Alt 点击该属性的秒表。
2. 输入表达式，或从"预设"中选一个。Ctrl + Enter 应用。
3. 红色 = 标记该行：点击它可修改或移除。Ctrl+Z 无法撤销。
4. 表达式的关键帧呈半透明。改动你的关键帧，它会自动重建。

<p align="center"><img src="../gifs/expressoes.gif" width="100%" alt="表达式: 一行文字即可让任意属性抖动、循环或旋转。"></p>

#### 主题

现成配色或自定义配色，全局生效。

1. 在 PrimeMod 面板中开启"主题"。
2. 选择配色。
3. 想要别的颜色？逐个颜色自己配。

<p align="center"><img src="../gifs/tema.gif" width="100%" alt="主题: 现成配色或自定义配色，全局生效。"></p>

#### 平滑时间轴

时间轴平滑滑到位。

1. 照常滚动或缩放时间轴。
2. 在"运动"中选择它如何起步和停止。
3. 如果觉得慢，调低 Duration。

<p align="center"><img src="../gifs/timeline-suave.gif" width="100%" alt="平滑时间轴: 时间轴平滑滑到位。"></p>

#### 菜单

带图标、精简、分组或分栏。

1. 照常右键单击剪辑。
2. 在上面选择排列方式。不会丢任何选项：看不到的在"更多"或所属分组里。
3. 其他右键菜单也换上新外观和图标，顺序照旧。
4. 顶部菜单（File、Edit...）换上同样外观，一切位置照旧。

<p align="center"><img src="../gifs/menus.gif" width="100%" alt="菜单: 带图标、精简、分组或分栏。"></p>

### 剪辑更快

每天为你省下点击次数。

#### 悬停缩略图

鼠标停住就显示该帧，播放指示器不动。

1. 将鼠标停在时间轴的剪辑上。
2. 显示该位置的画面，和监视器里一样。
3. 移动鼠标即消失。圆角、边框、阴影和时间在下面设置。

<p align="center"><img src="../gifs/miniatura.gif" width="100%" alt="悬停缩略图: 鼠标停住就显示该帧，播放指示器不动。"></p>

#### 缩略导航条

整个序列浓缩成一条，点一下就到。

1. 该长条位于时间轴标尺上方。
2. 点击任意位置，把播放指示器移过去。
3. 亮色区域是屏幕上的内容，含可见轨道。拖动它即可滚动。

<p align="center"><img src="../gifs/minimapa.gif" width="100%" alt="缩略导航条: 整个序列浓缩成一条，点一下就到。"></p>

#### J-Cut 和 L-Cut

只有视频或只有声音盖过相邻剪辑。

1. Alt + 单击剪辑只选视频或声音；Alt + Shift + 单击加选相邻剪辑。
2. 拖动两者之间的剪切点。
3. 剪辑开头的动画跟随剪切点。

<p align="center"><img src="../gifs/jl-cut.gif" width="100%" alt="J-Cut 和 L-Cut: 只有视频或只有声音盖过相邻剪辑。"></p>

#### 滚轮缩放

只需滚动滚轮，就会以鼠标所在位置缩放。**Alt + 滚轮** 用来滚动时间轴。

<p align="center"><img src="../gifs/zoom-na-roda.gif" width="100%" alt="滚轮缩放: 只需滚动滚轮，就会以鼠标所在位置缩放。Alt + 滚轮 用来滚动时间轴。"></p>

#### 持续播放

播放指示器跳过去，视频继续播放。

1. 按播放键。
2. 点击时间轴或标尺：视频从那里继续。
3. 要停止，照常按空格键。

<p align="center"><img src="../gifs/tocar-sem-parar.gif" width="100%" alt="持续播放: 播放指示器跳过去，视频继续播放。"></p>

#### 插入到时间轴

右键单击空白处，它就出现在那里。

1. 右键单击时间轴的空白处，剪辑之间或之后都可以。
2. 在此处创建：调整图层、空对象、颜色、文本或新序列。
3. 导入到此处：已复制的内容、最近下载、最近使用的项目或电脑中的文件。
4. 放在单击的时间和轨道上。不会删除任何内容：空隙较小时，会与空隙一样长。

<p align="center"><img src="../gifs/inserir.gif" width="100%" alt="插入到时间轴: 右键单击空白处，它就出现在那里。"></p>

#### 粘贴文件

Ctrl + V，它就进了时间轴。

1. 从浏览器复制图片、截图，或从文件夹复制文件。
2. 点击时间轴，按 Ctrl + V。
3. 放在播放指示器处的第一条空闲轨道上：不会覆盖任何内容。
4. 图片保存在项目旁的 PrimeMod 文件夹中。

<p align="center"><img src="../gifs/colar-arquivos.gif" width="100%" alt="粘贴文件: Ctrl + V，它就进了时间轴。"></p>

#### 解除嵌套

它们回到时间轴，画面保持不变。

1. 右键单击嵌套，选择“解除嵌套”。
2. 剪辑取代它的位置，并保留运动、效果和音量。
3. 嵌套仍在项目中。按 Ctrl+Z 可恢复。

<p align="center"><img src="../gifs/desfazer-nest.gif" width="100%" alt="解除嵌套: 它们回到时间轴，画面保持不变。"></p>

#### 像 After Effects 一样嵌套

它们留在剪辑上，随时可调。

1. 照常右键单击剪辑并选嵌套。
2. 选择把属性留在剪辑上，或全部移入。
3. 按 OK 确认。

<p align="center"><img src="../gifs/aninhar.gif" width="100%" alt="像 After Effects 一样嵌套: 它们留在剪辑上，随时可调。"></p>

#### 复制序列和嵌套

只改副本，原件保持不变。

1. 右键单击嵌套，选"复制嵌套"。
2. 剪辑留在原位，保留效果和关键帧。
3. 对已打开的序列，请用时间轴面板菜单。

<p align="center"><img src="../gifs/duplicar.gif" width="100%" alt="复制序列和嵌套: 只改副本，原件保持不变。"></p>

#### 对齐与分布

图片的边缘、居中和等间距，点两下搞定。

1. 在时间轴中选择剪辑并右键单击。
2. 对齐与分布：单个剪辑对齐到屏幕，多个则相互对齐。
3. 有关键帧时，整条路径一起移动。一次 Ctrl+Z 撤销。
4. 文字也可以：需在播放指示器处可见。

<p align="center"><img src="../gifs/alinhar.gif" width="100%" alt="对齐与分布: 图片的边缘、居中和等间距，点两下搞定。"></p>

#### Null 和调整图层

一个 null 带动全部，调整图层暂停。

1. 选择剪辑并右键单击。
2. 创建控制 Null：移动 null，全部跟着走。
3. 暂停调整图层：预览更流畅。导出前请恢复。

<p align="center"><img src="../gifs/null-e-ajuste.gif" width="100%" alt="Null 和调整图层: 一个 null 带动全部，调整图层暂停。"></p>

#### 卡顿透视

列出最拖慢的剪辑和效果。

1. 停止播放，右键单击任意剪辑。
2. 卡顿透视：对序列中的一些帧计时。需几秒钟，项目不会有任何改动。
3. 点击列表中的剪辑即可跳转。
4. 每帧的耗时是实测值。每个剪辑的占比是估算值。

<p align="center"><img src="../gifs/raio-x.gif" width="100%" alt="卡顿透视: 列出最拖慢的剪辑和效果。"></p>

### 小细节

简单的功能，没有时才发现少不了。

#### 视频轨道独显

眼睛图标旁边多了一个 **S**，和音频轨道一样：只显示该轨道。可以再加上其他轨道，取消最后一个 S 后一切恢复原样。

<p align="center"><img src="../gifs/solo-de-video.gif" width="100%" alt="视频轨道独显: 眼睛图标旁边多了一个 S，和音频轨道一样：只显示该轨道。可以再加上其他轨道，取消最后一个 S 后一切恢复原样。"></p>

#### 跨轨道拖动

按住第一个，拖到最后一个。

1. 按住某轨道的按钮不放。
2. 沿这一列拖动：其他按钮与第一个一致。
3. 适用于眼睛、锁、目标轨道、同步、M 和 S。

<p align="center"><img src="../gifs/arrastar-nas-faixas.gif" width="100%" alt="跨轨道拖动: 按住第一个，拖到最后一个。"></p>

#### 中键拖动

按住鼠标中键，像用手一样拖动时间轴。

<p align="center"><img src="../gifs/arrastar-no-meio.gif" width="100%" alt="中键拖动: 按住鼠标中键，像用手一样拖动时间轴。"></p>

#### 点击处移动播放头

点击剪辑或空白处，播放指示器就会移动到那里。开启时间轴对齐 (S) 时，会吸附到最近的剪切点。

<p align="center"><img src="../gifs/agulha-no-clique.gif" width="100%" alt="点击处移动播放头: 点击剪辑或空白处，播放指示器就会移动到那里。开启时间轴对齐 (S) 时，会吸附到最近的剪切点。"></p>

#### 滚轮逐帧

鼠标位于监视器上时按 **Shift + 滚轮**：每滚一格移动一帧。

<p align="center"><img src="../gifs/quadro-a-quadro.gif" width="100%" alt="滚轮逐帧: 鼠标位于监视器上时按 Shift + 滚轮：每滚一格移动一帧。"></p>

#### 轻量时间轴

手停即停，停在同一位置。

1. 开启模组，照常滚动时间轴。
2. 移动距离不变，只是没了等待。
3. 视频播放不受影响。

<p align="center"><img src="../gifs/timeline-leve.gif" width="100%" alt="轻量时间轴: 手停即停，停在同一位置。"></p>

#### 自动着色

文本、嵌套、图片、视频和音频，各有各的颜色。

1. 导入的素材直接带类型颜色。
2. 在时间轴中选择剪辑并右键单击。
3. 按类型着色。在下面选择颜色。

<p align="center"><img src="../gifs/cor-automatica.gif" width="100%" alt="自动着色: 文本、嵌套、图片、视频和音频，各有各的颜色。"></p>

#### 轨道图标

每条轨道一个图标：文本、图片、视频、人声、音乐、音效。

1. 图标在轨道头部，位于 Premiere 按钮之后。
2. 音频类型根据轨道、文件夹或文件名以及时长判断。
3. 如果判断错了，点击图标选择。选"自动"即恢复。

<p align="center"><img src="../gifs/icones-nas-faixas.gif" width="100%" alt="轨道图标: 每条轨道一个图标：文本、图片、视频、人声、音乐、音效。"></p>

#### Parent 标记

每个链接的剪辑都显示它的父级，或它有几个子级。

1. 照常用 Parent 链接剪辑：标记会自动出现。
2. 链条图标是子级，附父级名称。三个点是父级，附子级数量。
3. 同色即同一家族。红色是丢失父级的子级。

<p align="center"><img src="../gifs/selos-do-parent.gif" width="100%" alt="Parent 标记: 每个链接的剪辑都显示它的父级，或它有几个子级。"></p>

#### 轻量内存

内存立即归位，闲置部分进入休眠。

1. 开启即可，无需任何操作。
2. 闲置面板在使用时自动唤醒。
3. 不会增加电脑 RAM，也不会关闭程序。

<p align="center"><img src="../gifs/memoria-leve.gif" width="100%" alt="轻量内存: 内存立即归位，闲置部分进入休眠。"></p>

## 须知

- Puppet 和文字动画附带一个视频效果，安装程序会请求管理员权限。打开该项目的其他电脑也需要这个效果。
- Parenting 和 Parent 标记需要 Premiere 25.6 或更高版本。
- 表达式会变成关键帧，因此在任何电脑上导出的结果都相同。Ctrl+Z 无法撤销，请在输入框中移除。
- 如果监视器闪烁，请在主题中关闭"为视频周围上色"。
- 每个模组的完整说明见[葡萄牙语 README](../../README.md)。

## 其他作者的作品

**[MultiCam Switch](https://github.com/GPiason/MultiCam-Switch)**, [GPiason (@GuiPiason)](https://x.com/GuiPiason). 把游戏、摄像头和直播录在同一个 MP4 里？点击一下或用快捷键即可切换画面。这是一个独立的开源扩展，需要 Premiere 26 或更高版本。

## 参与

有想法、发现了问题，或想制作模组？可以用中文或英文留言。 [CONTRIBUTING.md](../../CONTRIBUTING.md) · [Issues](https://github.com/CakeDev4k/primemod/issues)

## 许可证

GPLv3。来自其他项目的内容已在声明中注明（葡萄牙语）。 [LICENCA](../../LICENCA) · [AVISOS.md](../../AVISOS.md)
