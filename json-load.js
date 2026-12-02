// ZIP読み込みボタンを押したらファイル選択を開く
document.getElementById("importButton").addEventListener("click", function () {
  document.getElementById("zipFile").click();
});

// 選択したZIPを読み込む
document.getElementById("zipFile").addEventListener(
  "change",
  async function (event) {
    const file = event.target.files[0];
    const message = document.getElementById("fileMessage");

    if (!file) return;

    try {
      // ZIPを展開
      const zip = await JSZip.loadAsync(file);

      // locations.json が存在するか確認
      const jsonEntry = zip.file("locations.json");

      if (!jsonEntry) {
        throw new Error("locations.json が見つかりません。");
      }

      // JSONを読み込む
      const data = JSON.parse(await jsonEntry.async("text"));

      if (!Array.isArray(data)) {
        throw new Error("JSONの形式が正しくありません。");
      }

      // 現在のデータを壊さないよう、一時領域に読み込む
      const importedLocations = [];
      const importedAudioFiles = new Map();

      for (let index = 0; index < data.length; index++) {
        const item = data[index];

        if (
          !item ||
          typeof item !== "object" ||
          !Number.isFinite(Number(item.latitude)) ||
          !Number.isFinite(Number(item.longitude)) ||
          Number(item.latitude) < -90 ||
          Number(item.latitude) > 90 ||
          Number(item.longitude) < -180 ||
          Number(item.longitude) > 180
        ) {
          throw new Error(`${index + 1}件目の座標が不正です。`);
        }

        const id = index + 1;

        const location = {
          id,
          name:
            typeof item.name === "string" && item.name.trim()
              ? item.name.trim()
              : `地点${id}`,
          latitude: Number(item.latitude),
          longitude: Number(item.longitude),
          audioFileName: ""
        };

        // JSONに音声ファイルへのパスがある場合
        if (item.audioFile) {
          if (
            typeof item.audioFile !== "string" ||
            !item.audioFile.startsWith("audio/") ||
            item.audioFile.split("/").includes("..")
          ) {
            throw new Error(`${id}件目の音声パスが不正です。`);
          }

          const audioEntry = zip.file(item.audioFile);

          if (!audioEntry) {
            throw new Error(`${id}件目の音声ファイルがありません。`);
          }

          // ZIPから音声データ本体を取り出す
          const audioBlob = await audioEntry.async("blob");
          const audioName = item.audioFile.split("/").pop();

          importedAudioFiles.set(id, {
            name: audioName,
            blob: audioBlob
          });

          location.audioFileName = audioName;
        }

        importedLocations.push(location);
      }

      // すべて正常に読み込めたら現在の地点データを置き換える
      locations = importedLocations;

      audioFiles.clear();
      for (const [id, audio] of importedAudioFiles) {
        audioFiles.set(id, audio);
      }

      nextId = locations.length + 1;

      renderLocations();

      if (message) {
        message.textContent =
          `${locations.length}件の地点と音声情報を読み込みました。`;
      }
    } catch (error) {
      console.error(error);

      if (message) {
        message.textContent =
          "ZIPを読み込めませんでした。ZIPの形式、JSON、音声ファイルを確認してください。";
      }
    } finally {
      // 同じファイルをもう一度選べるようにする
      event.target.value = "";
    }
  }
);