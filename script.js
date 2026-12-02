 // 初期位置：新潟駅付近
    const map = L.map("map").setView(
      [37.9119681, 139.0614003], 13
    );
    
// 地点IDをキーにして音声ファイルを保存する
const audioFiles = new Map();
const audioObjectUrls = new Map();
let selectedLocation = null;

let locations = [];
let nextId = 1;

    // OpenStreetMap の地図を表示
    L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }
    ).addTo(map);

    let marker = null;
    let selectedLatLng = null;

    // 地図をクリック・タップしたときの処理
  
// 地図をクリック・タップしたときの処理
map.on("click", function (event) {
  selectLocation(event.latlng.lat, event.latlng.lng);
});

function selectLocation(lat, lng, name = "") {
  // 選択中の座標を更新
  selectedLocation = { lat, lng };
  selectedLatLng = { lat, lng };

  // 緯度・経度を表示
  document.getElementById("lat").textContent = lat.toFixed(7);
  document.getElementById("lng").textContent = lng.toFixed(7);

  // 座標入力欄が存在する場合だけ更新
  const latInput = document.getElementById("selectedLatInput");
  const lngInput = document.getElementById("selectedLngInput");

  if (latInput) latInput.value = lat.toFixed(7);
  if (lngInput) lngInput.value = lng.toFixed(7);

  // 地点名入力欄が存在する場合だけ更新
  const nameInput = document.getElementById("locationName");
  if (nameInput) nameInput.value = name;

  // マーカーがあれば移動、なければ新規作成
  if (marker) {
    marker.setLatLng([lat, lng]);
  } else {
    marker = L.marker([lat, lng]).addTo(map);
  }

  // マーカーに座標を表示
  marker.bindPopup(
    `緯度: ${lat.toFixed(7)}<br>` +
    `経度: ${lng.toFixed(7)}`
  );
}

function renderLocations() {
  const list = document.getElementById("locationList");
  list.replaceChildren();

for (const url of audioObjectUrls.values()) {
  URL.revokeObjectURL(url);
}
audioObjectUrls.clear();

  document.getElementById("count").textContent = locations.length;

  if (locations.length === 0) {
    list.textContent = "地点はまだ登録されていません。";
    return;
  }

  locations.forEach(function (location) {
    const item = document.createElement("div");
    item.className = "location-item";

    // 地点名
    const name = document.createElement("strong");
    name.textContent = location.name;

    // 座標
    const coords = document.createElement("p");
    coords.textContent =
      `緯度: ${location.latitude.toFixed(7)}, ` +
      `経度: ${location.longitude.toFixed(7)}`;

    // 音声ファイル名を表示
    const audioLabel = document.createElement("p");
    audioLabel.textContent = getAudioLabel(location);

    // 音声ファイル選択欄
    const audioInput = document.createElement("input");
audioInput.type = "file";
audioInput.accept = ".wav,.mp3,audio/wav,audio/mpeg";
audioInput.style.display = "none";

const chooseAudioButton = document.createElement("button");
chooseAudioButton.type = "button";
chooseAudioButton.textContent = "音声ファイルを選択";

chooseAudioButton.addEventListener("click", function () {
  audioInput.click();
});

    // この入力欄がどの地点に属するかを指定
    audioInput.dataset.audioId = String(location.id);

    audioInput.addEventListener("change", function () {
      const file = audioInput.files[0];
      if (!file) return;

      const extension = file.name.split(".").pop().toLowerCase();

      if (!["wav", "mp3"].includes(extension)) {
        audioInput.value = "";
        alert("WAVまたはMP3ファイルを選択してください。");
        return;
      }

      // 音声ファイル本体を地点IDと関連付けて保存
      audioFiles.set(location.id, {
        name: file.name,
        blob: file
      });

      // 表示用のファイル名も更新
      location.audioFileName = file.name;
      audioLabel.textContent = getAudioLabel(location);
      renderLocations();

      const message = document.getElementById("fileMessage");
      if (message) {
        message.textContent =
          `「${file.name}」を「${location.name}」に登録しました。`;
      }
    });

    // 登録済み音声のプレーヤーを表示
// 登録済み音声のプレーヤーを表示
const audio = audioFiles.get(location.id);

if (audio) {
  const audioPlayer = document.createElement("audio");
  audioPlayer.controls = true;
  audioPlayer.preload = "metadata";

  const audioUrl = URL.createObjectURL(audio.blob);
  audioObjectUrls.set(location.id, audioUrl);

  audioPlayer.src = audioUrl;
  audioPlayer.style.width = "100%";

  item.appendChild(audioPlayer);
}

    // 操作ボタン
    const actions = document.createElement("div");
    actions.className = "location-actions";

    const show = document.createElement("button");
    show.textContent = "地図で表示";

    show.addEventListener("click", function () {
      map.setView(
        [location.latitude, location.longitude],
        17
      );

      selectLocation(
        location.latitude,
        location.longitude,
        location.name
      );
    });

    const remove = document.createElement("button");
    remove.textContent = "削除";

    remove.addEventListener("click", function () {
      // 地点だけでなく、対応する音声も削除
      audioFiles.delete(location.id);

      locations = locations.filter(
        x => x.id !== location.id
      );

      renderLocations();
    });

    actions.append(show, remove);
item.append(
  name,
  coords,
  audioLabel,
  chooseAudioButton,
  audioInput,
  actions
);
    list.appendChild(item);
  });
}

// 地点に登録されている音声名を取得
function getAudioLabel(location) {
  const audio = audioFiles.get(location.id);

  const fileName = audio
    ? audio.name
    : location.audioFileName;

  return fileName
    ? `音声ファイル：${fileName}`
    : "音声ファイル：未選択";
}

document.getElementById("locationList").addEventListener(
  "change",
  function (event) {
    const input = event.target;

    if (!input.matches('input[type="file"][data-audio-id]')) {
      return;
    }

    const file = input.files[0];
    if (!file) return;

    const locationId = Number(input.dataset.audioId);

    audioFiles.set(locationId, {
      name: file.name,
      blob: file
    });

    const message = document.getElementById("fileMessage");
    if (message) {
      message.textContent =
        `音声「${file.name}」を地点に登録しました。`;
    }
    renderLocations();
  }
);

document.getElementById("exportButton")
  .addEventListener("click", async function () {
    const message = document.getElementById("fileMessage");

    try {
      await exportLocations(locations, audioFiles);

      if (message) {
        message.textContent = "地点と音声をZIPに保存しました。";
      }
    } catch (error) {
      console.error(error);

      if (message) {
        message.textContent = "ZIP保存に失敗しました。";
      }
    }
  });

      // 地名・住所から場所を検索する
async function searchPlace() {
  const query = document
    .getElementById("placeSearch")
    .value.trim();

  const message = document.getElementById("searchMessage");
  const button = document.getElementById("searchButton");

  if (!query) {
    message.textContent = "地名や住所を入力してください。";
    return;
  }

  message.textContent = "検索中...";
  button.disabled = true;

  try {
    const params = new URLSearchParams({
      q: query,
      format: "jsonv2",
      limit: "1",
      "accept-language": "ja"
    });

    const response = await fetch(
      "https://nominatim.openstreetmap.org/search?" +
      params.toString()
    );

    if (!response.ok) {
      throw new Error("検索サービスに接続できませんでした。");
    }

    const results = await response.json();

    if (results.length === 0) {
      message.textContent = "場所が見つかりませんでした。";
      return;
    }

    const result = results[0];

    // 検索結果の緯度・経度
    const lat = Number(result.lat);
    const lng = Number(result.lon);

    const position = L.latLng(lat, lng);

    // 地図を検索地点に移動
    map.setView(position, 16);

    // マーカーを新規作成、または移動
  // 検索した地点を共通処理で反映
selectLocation(lat, lng, result.name || "");

// 検索した住所をポップアップに表示
marker.bindPopup(
  "<b>" + escapeHtml(result.display_name) + "</b>" +
  "<br>緯度: " + lat.toFixed(7) +
  "<br>経度: " + lng.toFixed(7)
).openPopup();

message.textContent = "検索しました！";

  } catch (error) {
    console.error(error);
    message.textContent =
      "検索に失敗しました。通信環境を確認してください。";
  } finally {
    button.disabled = false;
  }
}

// 検索ボタンをクリック
document.getElementById("searchButton")
  .addEventListener("click", searchPlace);

// Enterキーでも検索
document.getElementById("placeSearch")
  .addEventListener("keydown", function(event) {
    if (event.key === "Enter") {
      searchPlace();
    }
  });

// 検索結果の文字列をHTMLとして安全に表示する
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, function(char) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[char];
  });
}

document
  .getElementById("applyCoordinatesButton")
  .addEventListener("click", function () {
    const latInput =
      document.getElementById("selectedLatInput");

    const lngInput =
      document.getElementById("selectedLngInput");

    const lat = Number(latInput.value);
    const lng = Number(lngInput.value);

    const message =
      document.getElementById("selectionMessage");

    // 入力チェック
    if (
      latInput.value.trim() === "" ||
      lngInput.value.trim() === "" ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 || lat > 90 ||
      lng < -180 || lng > 180
    ) {
      message.textContent =
        "緯度は -90〜90、経度は -180〜180 で入力してください。";
      return;
    }

    // 地点名を取得
    const name = document
      .getElementById("locationName")
      .value.trim();
    // リストに追加
    locations.push({
      id: nextId++,
      name: name || `地点${nextId - 1}`,
      latitude: lat,
      longitude: lng,
      audioFileName: ""
    });

    // リストを画面に表示
    renderLocations();

    message.textContent = "座標を地点リストに追加しました！";
  });