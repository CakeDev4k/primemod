// Um projeto do Premiere com um item so: camada de ajuste, ou cor solida. Nem o script nem o QE sabem criar a primeira, e o QE nao deixa
// escolher a cor da segunda: importar e o unico caminho. Nasce no tamanho e na taxa da sequencia. O formato e o do KPrime, testado do
// 2020 em diante. ES3 e so ASCII.
$.thresholdInserirModelo = (function () {
  var TICKS = 254016000000, vez = 0, tabela = null, LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function hex(v, n) { var s = (v >>> 0).toString(16); while (s.length < n) s = "0" + s; return s.slice(-n); }
  function acaso() { return Math.floor(Math.random() * 0x10000); }
  // Sempre novo: com um repetido, o Premiere reaproveitaria o item do outro tamanho, ou da outra cor.
  function uuid() { vez++; return hex(new Date().getTime() & 0xffffffff, 8) + "-" + hex(acaso(), 4) + "-4" + hex(acaso(), 3) + "-" + hex(0x8000 | (acaso() & 0x3fff), 4) + "-" + hex(vez, 4) + hex(acaso(), 4) + hex(acaso(), 4); }
  function base64(b) {
    var r = "", i, x, y, z;
    for (i = 0; i < b.length; i += 3) {
      x = b[i]; y = i + 1 < b.length ? b[i + 1] : 0; z = i + 2 < b.length ? b[i + 2] : 0;
      r += LETRAS.charAt(x >> 2) + LETRAS.charAt(((x & 3) << 4) | (y >> 4)) + (i + 1 < b.length ? LETRAS.charAt(((y & 15) << 2) | (z >> 6)) : "=") + (i + 2 < b.length ? LETRAS.charAt(z & 63) : "=");
    }
    return r;
  }
  function crc(t) {
    var n, k, c;
    if (!tabela) { tabela = []; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1); tabela[n] = c >>> 0; } }
    c = 0xffffffff;
    for (n = 0; n < t.length; n++) c = (tabela[(c ^ t.charCodeAt(n)) & 255] ^ (c >>> 8)) >>> 0;
    return (c ^ 0xffffffff) >>> 0;
  }
  function quatro(v) { return String.fromCharCode(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255); }
  // gzip sem comprimir: aqui nao ha zlib, e o Premiere aceita.
  function gzip(t) {
    var r = "\x1F\x8B\x08\x00\x00\x00\x00\x00\x00\x03", p = 0, n, m;
    while (p < t.length) { n = Math.min(65535, t.length - p); m = (~n) & 65535; r += String.fromCharCode(p + n >= t.length ? 1 : 0, n & 255, n >>> 8, m & 255, m >>> 8) + t.substr(p, n); p += n; }
    return r + quatro(crc(t)) + quatro(t.length);
  }
  function xmlVideoSettings(id, fmt) {
      return '\t<VideoSettings ObjectID="' + id + '" ClassID="58474264-30c4-43a2-bba5-dc0812df8a3a" Version="9">\n' +
          '\t\t<FrameRate>' + fmt.frameTicks + '</FrameRate>\n' +
          '\t\t<FrameSize>0,0,' + fmt.width + ',' + fmt.height + '</FrameSize>\n' +
          '\t\t<PixelAspectRatio>' + fmt.parNum + ',' + fmt.parDen + '</PixelAspectRatio>\n' +
          '\t\t<MaximumBitDepth>false</MaximumBitDepth>\n' +
          '\t</VideoSettings>\n';
  }

  function xmlAudioSettings(id) {
      return '\t<AudioSettings ObjectID="' + id + '" ClassID="6baf5521-b132-4634-840e-13cec5bc86a4" Version="7">\n' +
          '\t\t<FrameRate>5292000</FrameRate>\n' +
          '\t\t<ChannelType>1</ChannelType>\n' +
          '\t</AudioSettings>\n';
  }

  function xmlVideoCompileSettings(id, videoSettingsId) {
      return '\t<VideoCompileSettings ObjectID="' + id + '" ClassID="db372db5-7de2-4d3c-98ae-f42659d77b22" Version="9">\n' +
          '\t\t<VideoSettings ObjectRef="' + videoSettingsId + '"/>\n' +
          '\t\t<VideoCompilerClassIDFourCC>1061109567</VideoCompilerClassIDFourCC>\n' +
          '\t\t<VideoFileTypeFourCC>1096173910</VideoFileTypeFourCC>\n' +
          '\t\t<Compressor>1685288558</Compressor>\n' +
          '\t\t<Depth>24</Depth>\n' +
          '\t\t<Aspect43>false</Aspect43>\n' +
          '\t\t<Quality>100</Quality>\n' +
          '\t\t<UseDataRate>false</UseDataRate>\n' +
          '\t\t<DataRate>3500</DataRate>\n' +
          '\t\t<ForceRecompress>true</ForceRecompress>\n' +
          '\t\t<ForceRecompressValue>2</ForceRecompressValue>\n' +
          '\t\t<Deinterlace>false</Deinterlace>\n' +
          '\t\t<IgnoreVideoFilters>false</IgnoreVideoFilters>\n' +
          '\t\t<OptimizeStills>false</OptimizeStills>\n' +
          '\t\t<FramesAtMarkers>false</FramesAtMarkers>\n' +
          '\t\t<RealTimePreview>true</RealTimePreview>\n' +
          '\t\t<VideoFieldType>0</VideoFieldType>\n' +
          '\t\t<DoKeyframeEveryNFrames>false</DoKeyframeEveryNFrames>\n' +
          '\t\t<DoKeyframeEveryNFramesValue>0</DoKeyframeEveryNFramesValue>\n' +
          '\t\t<AddKeyframesAtMarkers>false</AddKeyframesAtMarkers>\n' +
          '\t\t<AddKeyframesAtEdits>false</AddKeyframesAtEdits>\n' +
          '\t\t<RelativeFrameSize>1</RelativeFrameSize>\n' +
          '\t\t<RenderDepth>0</RenderDepth>\n' +
          '\t</VideoCompileSettings>\n';
  }

  function xmlAudioCompileSettings(id, audioSettingsId) {
      return '\t<AudioCompileSettings ObjectID="' + id + '" ClassID="34b10007-ab6d-49a7-bac5-7b60d919e387" Version="6">\n' +
          '\t\t<AudioSettings ObjectRef="' + audioSettingsId + '"/>\n' +
          '\t\t<Compressor>1380013856</Compressor>\n' +
          '\t\t<Interleave>1</Interleave>\n' +
          '\t\t<SampleType>3</SampleType>\n' +
          '\t</AudioCompileSettings>\n';
  }

  function xmlCompileSettings(id, videoId, audioId, isPreview) {
      return '\t<CompileSettings ObjectID="' + id + '" ClassID="18a35d66-597e-4157-b783-938b5bec3547" Version="4">\n' +
          '\t\t<VideoCompileSettings ObjectRef="' + videoId + '"/>\n' +
          '\t\t<AudioCompileSettings ObjectRef="' + audioId + '"/>\n' +
          '\t\t<CompilerClassIDFourCC>' + (isPreview ? "1061109567" : "0") + '</CompilerClassIDFourCC>\n' +
          '\t\t<CompilerFourCC>' + (isPreview ? "1096173910" : "0") + '</CompilerFourCC>\n' +
          '\t\t<ExportVideo>true</ExportVideo>\n' +
          '\t\t<ExportAudio>true</ExportAudio>\n' +
          '\t\t<AddToProjectWhenFinished>true</AddToProjectWhenFinished>\n' +
          '\t\t<BeepWhenFinished>false</BeepWhenFinished>\n' +
          '\t\t<ExportWorkAreaOnly>false</ExportWorkAreaOnly>\n' +
          '\t\t<EmbedProjectLink>false</EmbedProjectLink>\n' +
          '\t</CompileSettings>\n';
  }

  function xmlDoItem(cor, fmt, itemName) {
      var isAdjustment = !cor;
      var name = itemName;

      var uidRoot = uuid();
      var uidClipItem = uuid();
      var uidMaster = uuid();
      var uidMedia = uuid();

      var xml = '<?xml version="1.0" encoding="UTF-8" ?>\n<PremiereData Version="3">\n';
      xml += '\t<Project ObjectRef="1"/>\n';
      xml += '\t<Project ObjectID="1" ClassID="62ad66dd-0dcd-42da-a660-6d8fbde94876" Version="38">\n' +
          '\t\t<Node Version="1">\n' +
          '\t\t\t<Properties Version="1">\n' +
          '\t\t\t\t<MZ.NextSequenceIndex>1</MZ.NextSequenceIndex>\n' +
          '\t\t\t\t<MZ.Project.ApplicationID>Pro</MZ.Project.ApplicationID>\n' +
          '\t\t\t\t<MZ.Project.GUID>' + uuid() + '</MZ.Project.GUID>\n' +
          '\t\t\t</Properties>\n' +
          '\t\t</Node>\n' +
          '\t\t<RootProjectItem ObjectURef="' + uidRoot + '"/>\n' +
          '\t\t<ProjectSettings ObjectRef="3"/>\n' +
          '\t\t<MovieCompileSettings ObjectRef="4"/>\n' +
          '\t\t<StillCompileSettings ObjectRef="5"/>\n' +
          '\t\t<AudioCompileSettings ObjectRef="6"/>\n' +
          '\t\t<CustomCompileSettings ObjectRef="7"/>\n' +
          '\t\t<VideoPreviewCompileSettings ObjectRef="8"/>\n' +
          '\t\t<ScratchDiskSettings ObjectRef="9"/>\n' +
          '\t\t<IngestSettings ObjectRef="10"/>\n' +
          '\t\t<NextSequenceID>1</NextSequenceID>\n' +
          '\t\t<NextID>1000008</NextID>\n' +
          '\t</Project>\n';
      xml += '\t<RootProjectItem ObjectUID="' + uidRoot + '" ClassID="1c307a89-9318-47d7-a583-bf2553736543" Version="1">\n' +
          '\t\t<ProjectItem Version="1">\n' +
          '\t\t\t<Node Version="1">\n' +
          '\t\t\t\t<Properties Version="1">\n\t\t\t\t</Properties>\n' +
          '\t\t\t\t<ID>1000000</ID>\n' +
          '\t\t\t</Node>\n' +
          '\t\t\t<Name>Root Bin</Name>\n' +
          '\t\t</ProjectItem>\n' +
          '\t\t<ProjectItemContainer Version="1">\n' +
          '\t\t\t<Items Version="1">\n' +
          '\t\t\t\t<Item Index="0" ObjectURef="' + uidClipItem + '"/>\n' +
          '\t\t\t</Items>\n' +
          '\t\t</ProjectItemContainer>\n' +
          '\t</RootProjectItem>\n';
      xml += '\t<ProjectSettings ObjectID="3" ClassID="50c16708-a1a1-4d2f-98d5-4e283ae28353" Version="18">\n' +
          '\t\t<VideoSettings ObjectRef="12"/>\n' +
          '\t\t<AudioSettings ObjectRef="13"/>\n' +
          '\t\t<VideoCompileSettings ObjectRef="14"/>\n' +
          '\t\t<AudioCompileSettings ObjectRef="15"/>\n' +
          '\t\t<CaptureSettings ObjectRef="16"/>\n' +
          '\t\t<DefaultSequenceSettings ObjectRef="17"/>\n' +
          '\t\t<EditingModeID>00000000-0000-0000-0000-000000000000</EditingModeID>\n' +
          '\t\t<PreviewFileFormatID>00000000-0000-0000-0000-000000000000</PreviewFileFormatID>\n' +
          '\t\t<VideoTimeDisplay>102</VideoTimeDisplay>\n' +
          '\t\t<VideoTimeDisplayInitial>102</VideoTimeDisplayInitial>\n' +
          '\t\t<AudioTimeDisplay>200</AudioTimeDisplay>\n' +
          '\t\t<ActionSafeWidth>10</ActionSafeWidth>\n' +
          '\t\t<ActionSafeHeight>10</ActionSafeHeight>\n' +
          '\t\t<TitleSafeWidth>20</TitleSafeWidth>\n' +
          '\t\t<TitleSafeHeight>20</TitleSafeHeight>\n' +
          '\t\t<ShouldScaleMedia>false</ShouldScaleMedia>\n' +
          '\t\t<UsePreviewCache>false</UsePreviewCache>\n' +
          '\t\t<GraphicsWhiteLuminance>100</GraphicsWhiteLuminance>\n' +
          '\t</ProjectSettings>\n';
      for (var c = 0; c < 5; c++) {
          xml += xmlCompileSettings(4 + c, 18 + c * 2, 19 + c * 2, c === 4);
      }

      xml += '\t<ScratchDiskSettings ObjectID="9" ClassID="4c6ed82b-a81c-4df1-8bd0-750504c4b560" Version="4">\n' +
          '\t\t<CapturedVideoLocation0>SameAsProject</CapturedVideoLocation0>\n' +
          '\t\t<CapturedAudioLocation0>SameAsProject</CapturedAudioLocation0>\n' +
          '\t\t<VideoPreviewLocation0>SameAsProject</VideoPreviewLocation0>\n' +
          '\t\t<AudioPreviewLocation0>SameAsProject</AudioPreviewLocation0>\n' +
          '\t\t<AutoSaveLocation0>SameAsProject</AutoSaveLocation0>\n' +
          '\t\t<CCLibrariesLocation0>SameAsProject</CCLibrariesLocation0>\n' +
          '\t\t<CapsuleMediaLocation0>SameAsProject</CapsuleMediaLocation0>\n' +
          '\t\t<DVDEncodingLocation0>SameAsProject</DVDEncodingLocation0>\n' +
          '\t\t<TransferMediaLocation0>SameAsProject</TransferMediaLocation0>\n' +
          '\t</ScratchDiskSettings>\n';

      xml += '\t<IngestSettings ObjectID="10" ClassID="2db8f76b-2c37-48ee-925d-9a4f7278152d" Version="1">\n' +
          '\t\t<Enabled>false</Enabled>\n' +
          '\t\t<Action>copy</Action>\n' +
          '\t\t<CopyDestination>SameAsProject</CopyDestination>\n' +
          '\t</IngestSettings>\n';

      xml += xmlVideoSettings(12, fmt) + xmlAudioSettings(13);
      xml += xmlVideoCompileSettings(14, 28) + xmlAudioCompileSettings(15, 29);

      xml += '\t<CaptureSettings ObjectID="16" ClassID="328c2aa2-47f9-4211-805b-b6a6dbd4ca29" Version="10">\n' +
          '\t\t<RecorderID>00000000-0000-0000-0000-000000000000</RecorderID>\n' +
          '\t\t<VideoFrameRate>9223372036854775807</VideoFrameRate>\n' +
          '\t\t<VideoFrameSize>0,0,0,0</VideoFrameSize>\n' +
          '\t\t<VideoCompressorFourCC>0</VideoCompressorFourCC>\n' +
          '\t\t<AudioCompressorFourCC>0</AudioCompressorFourCC>\n' +
          '\t\t<AudioFrameRate>9223372036854775807</AudioFrameRate>\n' +
          '\t\t<AudioSampleType>-1</AudioSampleType>\n' +
          '\t\t<AudioChannelType>0</AudioChannelType>\n' +
          '\t\t<AbortCaptureOnDroppedFrames>false</AbortCaptureOnDroppedFrames>\n' +
          '\t</CaptureSettings>\n';

      xml += '\t<DefaultSequenceSettings ObjectID="17" ClassID="567bdf53-d6d9-4d61-b2f1-f4834bebea9b" Version="2">\n' +
          '\t\t<TotalVideoTracks>1</TotalVideoTracks>\n' +
          '\t\t<DefaultAudioStandardMonoTracks>0</DefaultAudioStandardMonoTracks>\n' +
          '\t\t<DefaultAudioStandardStereoTracks>1</DefaultAudioStandardStereoTracks>\n' +
          '\t\t<DefaultAudioStandard51Tracks>0</DefaultAudioStandard51Tracks>\n' +
          '\t\t<DefaultAudioSubmixMonoTracks>0</DefaultAudioSubmixMonoTracks>\n' +
          '\t\t<DefaultAudioSubmixStereoTracks>0</DefaultAudioSubmixStereoTracks>\n' +
          '\t\t<DefaultAudioSubmix51Tracks>0</DefaultAudioSubmix51Tracks>\n' +
          '\t</DefaultSequenceSettings>\n';
      for (var p = 0; p < 5; p++) {
          xml += xmlVideoCompileSettings(18 + p * 2, 30 + p * 2);
          xml += xmlAudioCompileSettings(19 + p * 2, 31 + p * 2);
      }
      for (var s = 0; s < 6; s++) {
          xml += xmlVideoSettings(28 + s * 2, fmt) + xmlAudioSettings(29 + s * 2);
      }
      xml += '\t<ClipProjectItem ObjectUID="' + uidClipItem + '" ClassID="cb4e0ed7-aca1-4171-8525-e3658dec06dd" Version="1">\n' +
          '\t\t<ProjectItem Version="1">\n' +
          '\t\t\t<Node Version="1">\n' +
          '\t\t\t\t<Properties Version="1">\n' +
          '\t\t\t\t\t<project.icon.view.grid.order>0</project.icon.view.grid.order>\n' +
          '\t\t\t\t</Properties>\n' +
          '\t\t\t</Node>\n' +
          '\t\t\t<Name>' + name + '</Name>\n' +
          '\t\t</ProjectItem>\n' +
          '\t\t<MasterClip ObjectURef="' + uidMaster + '"/>\n' +
          '\t</ClipProjectItem>\n';

      xml += '\t<MasterClip ObjectUID="' + uidMaster + '" ClassID="fb11c33a-b0a9-4465-aa94-b6d5db2628cf" Version="11">\n' +
          '\t\t<LoggingInfo ObjectRef="40"/>\n' +
          '\t\t<Clips Version="1">\n' +
          '\t\t\t<Clip Index="0" ObjectRef="41"/>\n' +
          '\t\t</Clips>\n' +
          '\t\t<AudioClipChannelGroups ObjectRef="42"/>\n' +
          '\t\t<Name>' + name + '</Name>\n' +
          (isAdjustment ? '\t\t<IsAdjustmentLayer>true</IsAdjustmentLayer>\n' : '') +
          '\t\t<OriginatingProjectGuid>00000000-0000-0000-0000-000000000000</OriginatingProjectGuid>\n' +
          '\t\t<OriginatingMasterClipID>00000000-0000-0000-0000-000000000000</OriginatingMasterClipID>\n' +
          '\t\t<MasterClipChangeVersion>0</MasterClipChangeVersion>\n' +
          '\t</MasterClip>\n';

      xml += '\t<ClipLoggingInfo ObjectID="40" ClassID="77ab7fdd-dcdf-465d-9906-7a330ca1e738" Version="8">\n' +
          '\t\t<CaptureMode>2</CaptureMode>\n' +
          '\t\t<ClipName>' + name + '</ClipName>\n' +
          '\t\t<MediaFrameRate>' + fmt.frameTicks + '</MediaFrameRate>\n' +
          '\t\t<TimecodeFormat>102</TimecodeFormat>\n' +
          '\t</ClipLoggingInfo>\n';
      var outPoint = String(5 * TICKS);
      xml += '\t<VideoClip ObjectID="41" ClassID="9308dbef-2440-4acb-9ab2-953b9a4e82ec" Version="11">\n' +
          '\t\t<Clip Version="18">\n' +
          '\t\t\t<Node Version="1">\n' +
          '\t\t\t\t<Properties Version="1">\n' +
          '\t\t\t\t\t<BE.Prefs.SyntheticMedia.DefaultIsDropFrame>true</BE.Prefs.SyntheticMedia.DefaultIsDropFrame>\n' +
          '\t\t\t\t</Properties>\n' +
          '\t\t\t</Node>\n' +
          '\t\t\t<Source ObjectRef="49"/>\n' +
          '\t\t\t<ClipID>' + uuid() + '</ClipID>\n' +
          '\t\t\t<InPoint>0</InPoint>\n' +
          '\t\t\t<OutPoint>' + outPoint + '</OutPoint>\n' +
          '\t\t\t<InUse>false</InUse>\n' +
          '\t\t</Clip>\n' +
          '\t</VideoClip>\n';

      xml += '\t<ClipChannelGroupVectorSerializer ObjectID="42" ClassID="a3127a8c-95d4-456e-a7f5-171b3f922426" Version="1">\n' +
          '\t</ClipChannelGroupVectorSerializer>\n';

      xml += '\t<VideoMediaSource ObjectID="49" ClassID="e64ddf74-8fac-4682-8aa8-0e0ca2248949" Version="2">\n' +
          '\t\t<MediaSource Version="4">\n' +
          '\t\t\t<Content Version="10">\n\t\t\t</Content>\n' +
          '\t\t\t<Media ObjectURef="' + uidMedia + '"/>\n' +
          '\t\t</MediaSource>\n' +
          '\t\t<OriginalDuration>' + "10973491200000000" + '</OriginalDuration>\n' +
          '\t</VideoMediaSource>\n';
      var importerPrefs = "";
      if (!isAdjustment) {
          importerPrefs = '\t\t<ImporterPrefs Encoding="base64" BinaryHash="' + uuid() + '">' +
              base64([parseInt(cor.substr(0, 2), 16), parseInt(cor.substr(2, 2), 16), parseInt(cor.substr(4, 2), 16), 0, 1, 0, 0, 0]) + '\n\t\t</ImporterPrefs>\n';
      }

      xml += '\t<Media ObjectUID="' + uidMedia + '" ClassID="7a5c103e-f3ac-4391-b6b4-7cc3d2f9a7ff" Version="27">\n' +
          '\t\t<VideoStream ObjectRef="52"/>\n' +
          importerPrefs +
          '\t\t<FilePath>' + (isAdjustment ? "1112293707" : "1129270354") + '</FilePath>\n' +
          '\t\t<Infinite>true</Infinite>\n' +
          '\t\t<ImplementationID>' + "42008e7a-de6f-4270-96de-7e287abb9b4b" + '</ImplementationID>\n' +
          '\t\t<Title>' + name + '</Title>\n' +
          '\t\t<ActualMediaFilePath>' + (isAdjustment ? "1112293707" : "1129270354") + '</ActualMediaFilePath>\n' +
          '\t\t<ContentAndMetadataState>00000000-0000-0000-0000-000000000000</ContentAndMetadataState>\n' +
          '\t\t<ConformedAudioRate>9223372036854775807</ConformedAudioRate>\n' +
          '\t</Media>\n';
      xml += '\t<VideoStream ObjectID="52" ClassID="a36e4719-3ec6-4a0c-ab11-8b4aab377aa5" Version="19">\n' +
          '\t\t<IsStill>true</IsStill>\n' +
          (isAdjustment ? '\t\t<IsContinuousTime>true</IsContinuousTime>\n' : '') +
          '\t\t<SelectedColorSpace>{}</SelectedColorSpace>\n' +
          '\t\t<OverriddenColorSpace>{}</OverriddenColorSpace>\n' +
          '\t\t<InputLUTSpecified>false</InputLUTSpecified>\n' +
          '\t\t<InputLUTID>00000000-0000-0000-0000-000000000000</InputLUTID>\n' +
          '\t\t<FrameRate>' + fmt.frameTicks + '</FrameRate>\n' +
          '\t\t<FrameRect>0,0,' + fmt.width + ',' + fmt.height + '</FrameRect>\n' +
          '\t\t<Duration>' + "10973491200000000" + '</Duration>\n' +
          '\t\t<CodecType>' + "1380013856" + '</CodecType>\n' +
          '\t\t<FieldTypeIsUncertain>true</FieldTypeIsUncertain>\n' +
          '\t</VideoStream>\n';

      return xml + '</PremiereData>\n';
  }
  // cor: "RRGGBB", ou "" para camada de ajuste. f: { width, height, frameTicks, parNum, parDen }.
  function gravar(cor, f, nome) {
    var a = new File(Folder.temp.fsName + "/primemod_" + hex(acaso(), 4) + hex(new Date().getTime() & 0xffffffff, 8) + ".prproj"), ok;
    a.encoding = "BINARY"; a.lineFeed = "Unix";
    if (!a.open("w")) return null;
    ok = a.write(gzip(xmlDoItem(cor, f, nome)));
    a.close();
    return ok ? a : null;
  }
  return { pronto: function () { return "{\"ok\":true}"; }, gravar: gravar, xml: xmlDoItem, gzip: gzip };
})();
