async function exportLocations(locations, audioFiles) {
  const zip = new JSZip();
  const audioFolder = zip.folder("audio");

  // 同名ファイルが複数ある場合に備えて、ZIP内のパスを管理
  const usedPaths = new Set();

  const exportData = [];

  for (const location of locations) {
    const audio = audioFiles.get(location.id);

    const item = {
      name: location.name,
      latitude: location.latitude,
      longitude: location.longitude
    };

    if (audio) {
      // 元のファイル名をそのまま使用
      const fileName = audio.name;
      const audioPath = `audio/${fileName}`;

      // 同じ名前の音声があると上書きになるため、保存を中止
      if (usedPaths.has(audioPath)) {
        throw new Error(
          `同じファイル名の音声があります: ${fileName}`
        );
      }

      usedPaths.add(audioPath);

      item.audioFile = audioPath;

      // 元のファイル名で音声をZIPに格納
      audioFolder.file(fileName, audio.blob);
    }

    exportData.push(item);
  }

  zip.file(
    "locations.json",
    JSON.stringify(exportData, null, 2)
  );

  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "locations-package.zip";
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}