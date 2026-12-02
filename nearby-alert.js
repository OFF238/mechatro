// ===== ZIP読み込み部分：ここから置き換え =====

const zipInput = document.getElementById('zipFile');
const radiusInput = document.getElementById('radius');
const loadBtn = document.getElementById('loadBtn');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const loadStatus = document.getElementById('loadStatus');
const statusEl = document.getElementById('status');
const currentPositionEl = document.getElementById('currentPosition');
const accuracyEl = document.getElementById('accuracy');
const errorEl = document.getElementById('error');
const locationsEl = document.getElementById('locations');

let locations = [];
let audioByName = new Map();
let audioUrls = new Map();
let currentPosition = null;
let serialPort = null;
let serialReader = null;
let serialRunning = false;

const triggered = new Set();
const rearmDistanceMeters = 30;

function baseName(path) {
  return path.split('/').pop();
}

function revokeAudioUrls() {
  for (const url of new Set(audioUrls.values())) {
    URL.revokeObjectURL(url);
  }
  audioUrls.clear();
}

// JSONの地点データを読み取る
function normalizeLocations(data) {
  const rows = Array.isArray(data) ? data : data.locations;

  if (!Array.isArray(rows)) {
    throw new Error(
      '地点一覧のJSON形式が想定と異なります。'
    );
  }

  return rows.map((row, index) => {
    const lat = Number(row.lat ?? row.latitude);
    const lng = Number(row.lng ?? row.lon ?? row.longitude);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 || lat > 90 ||
      lng < -180 || lng > 180
    ) {
      throw new Error(
        `地点${index + 1}の緯度・経度を読み取れません。`
      );
    }

    return {
      id: String(row.id ?? row.name ?? `location-${index + 1}`),
      name: String(row.name ?? row.title ?? `地点${index + 1}`),
      lat,
      lng,
      audioFile: String(
        row.audioFile ?? row.audioName ?? row.audio ?? ''
      )
    };
  });
}

// ZIP読み込みボタン：イベント登録はこれ1つだけ
loadBtn.addEventListener('click', async () => {
  errorEl.textContent = '';
  loadStatus.textContent = 'ZIPを読み込んでいます…';
  startBtn.disabled = true;

  try {
    const zipFile = zipInput.files[0];

    if (!zipFile) {
      throw new Error('ZIPファイルを選択してください。');
    }

    if (typeof JSZip === 'undefined') {
      throw new Error(
        'JSZipを読み込めません。インターネット接続とHTMLのscriptタグを確認してください。'
      );
    }

    const zip = await JSZip.loadAsync(zipFile);
    const files = Object.values(zip.files).filter(file => !file.dir);

    const jsonFiles = files.filter(file =>
      file.name.toLowerCase().endsWith('.json')
    );

    if (jsonFiles.length === 0) {
      throw new Error('ZIPの中にJSONファイルがありません。');
    }

    let data = null;

    for (const file of jsonFiles) {
      try {
        const text = await file.async('text');
        const parsed = JSON.parse(text);

        if (
          Array.isArray(parsed) ||
          Array.isArray(parsed.locations)
        ) {
          data = parsed;
          break;
        }
      } catch (e) {
        // 別のJSONファイルを確認する
      }
    }

    if (!data) {
      throw new Error(
        '地点一覧のJSONを特定できません。ZIP内のJSON形式を確認してください。'
      );
    }

    const newLocations = normalizeLocations(data);

    // ZIP内の音声をファイル名を維持して登録
    revokeAudioUrls();
    audioByName.clear();

    const audioFiles = files.filter(file =>
      /\.(mp3|wav|m4a|ogg|aac)$/i.test(file.name)
    );

    for (const file of audioFiles) {
      const blob = await file.async('blob');
      const name = baseName(file.name);
      const url = URL.createObjectURL(blob);

      audioByName.set(file.name, blob);
      audioByName.set(name, blob);

      audioUrls.set(file.name, url);
      audioUrls.set(name, url);
    }

    locations = newLocations;
    triggered.clear();

    renderLocations();

    loadStatus.textContent =
      `読み込み完了：地点 ${locations.length} 件、音声 ${audioFiles.length} 件`;

    startBtn.disabled = locations.length === 0;

  } catch (error) {
    locations = [];
    startBtn.disabled = true;
    renderLocations();

    loadStatus.textContent = 'ZIPの読み込みに失敗しました。';
    errorEl.textContent = error.message || String(error);

    console.error('ZIP読み込みエラー:', error);
  }
});

// ===== ZIP読み込み部分：ここまで =====
// 再生距離を取得
function getRadius() {
  const n = Number(radiusInput.value);

  if (!Number.isFinite(n)) return 50;

  return Math.min(2000, Math.max(5, n));
}


// 2地点間の距離をメートルで計算
function distanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;

  const toRad = value => value * Math.PI / 180;

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const radLat1 = toRad(lat1);
  const radLat2 = toRad(lat2);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radLat1) *
    Math.cos(radLat2) *
    Math.sin(dLng / 2) ** 2;

  return 2 * R * Math.asin(
    Math.sqrt(Math.min(1, h))
  );
}


// 地点一覧を画面に表示
function renderLocations() {
  locationsEl.replaceChildren();

  if (!locations.length) {
    locationsEl.textContent =
      '地点データを読み込むと、ここに一覧が表示されます。';
    return;
  }

  for (const loc of locations) {
    const div = document.createElement('div');
    div.className = 'location';

    const title = document.createElement('strong');
    title.textContent = loc.name;

    const details = document.createElement('div');
    details.className = 'muted';

    details.textContent =
      `${loc.lat.toFixed(6)}, ${loc.lng.toFixed(6)}` +
      ` · 音声: ${loc.audioFile || '未設定'}`;

    const distance = document.createElement('div');
    distance.className = 'distance';
    distance.id = `distance-${safeId(loc.id)}`;

    distance.textContent = currentPosition
      ? '距離を計算中…'
      : '距離：未取得';

    div.append(title, details, distance);
    locationsEl.append(div);
  }
}


// 地点IDをHTML要素のIDに使える形にする
function safeId(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, '_');
}


// 現在地と各地点の距離を計算
function updateDistances() {
  if (!currentPosition) return;

  const latitude = currentPosition.coords.latitude;
  const longitude = currentPosition.coords.longitude;
  const radius = getRadius();

  for (const loc of locations) {
    const distance = distanceMeters(
      latitude,
      longitude,
      loc.lat,
      loc.lng
    );

    const el = document.getElementById(
      `distance-${safeId(loc.id)}`
    );

    if (el) {
      el.textContent =
        `距離：約 ${Math.round(distance)} m` +
        (distance <= radius ? '（再生範囲内）' : '');
    }

    // 十分に離れたら、次回の通知を可能にする
    if (distance > radius + rearmDistanceMeters) {
      triggered.delete(loc.id);

    // 設定距離以内に入り、まだ通知していない場合
    } else if (
      distance <= radius &&
      !triggered.has(loc.id)
    ) {
      // 音声再生より先に記録し、連続通知を防ぐ
      triggered.add(loc.id);

      playLocationAudio(loc);
    }
  }
}


// 地点に設定された音声を再生
async function playLocationAudio(loc) {
const file = audioByName.get(loc.audioFile);
const url = audioUrls.get(loc.audioFile);

  if (!loc.audioFile || !audioByName.has(loc.audioFile) || !url) {
    statusEl.textContent =
      `「${loc.name}」に接近しましたが、音声ファイルが見つかりません。`;
    return;
  }

  try {
    const audio = new Audio(url);

    audio.preload = 'auto';

    statusEl.textContent =
      `「${loc.name}」の音声を再生中`;

    await audio.play();

    audio.addEventListener('ended', () => {
      statusEl.textContent =
        `「${loc.name}」の通知済み`;
    }, { once: true });

    audio.addEventListener('error', () => {
      statusEl.textContent =
        `「${loc.name}」の音声を再生できませんでした。`;
    }, { once: true });

  } catch (error) {
    statusEl.textContent =
      '音声を再生できませんでした。';

    errorEl.textContent =
      'ブラウザの音声再生制限や、音声ファイルを確認してください。';
  }
}

// NMEAの緯度・経度を十進数に変換
function nmeaToDecimal(value, direction) {
  if (!value || !direction) return null;

  const degreeLength =
    direction === "N" || direction === "S" ? 2 : 3;

  const degrees = Number(value.slice(0, degreeLength));
  const minutes = Number(value.slice(degreeLength));

  if (!Number.isFinite(degrees) || !Number.isFinite(minutes)) {
    return null;
  }

  let result = degrees + minutes / 60;

  if (direction === "S" || direction === "W") {
    result *= -1;
  }

  return result;
}


// NMEAのGGA文を処理
function processNMEA(line) {
  const fields = line.trim().split(",");
  const sentence = fields[0] || "";

  // GGA文のみ使用
  if (!sentence.endsWith("GGA")) return;

  // 測位品質：0は未測位
  const quality = Number(fields[6]);

  if (!quality) {
    statusEl.textContent = "NMEA受信中：測位待ち";
    return;
  }

  const lat = nmeaToDecimal(fields[2], fields[3]);
  const lng = nmeaToDecimal(fields[4], fields[5]);

  if (lat === null || lng === null) return;

  const hdop = Number(fields[8]);

  // 既存の距離計算が使う形式に合わせる
  currentPosition = {
    coords: {
      latitude: lat,
      longitude: lng,
      accuracy: null
    },
    timestamp: Date.now()
  };

  currentPositionEl.textContent =
    `${lat.toFixed(6)}, ${lng.toFixed(6)}`;

  // HDOPはメートル単位の誤差ではない
  accuracyEl.textContent = Number.isFinite(hdop)
    ? `HDOP ${hdop}`
    : "HDOP 不明";

  statusEl.textContent = "QZ1のNMEAデータで監視中";

  // 既存の接近判定を実行
  updateDistances();
}


// 測位開始
startBtn.addEventListener("click", async () => {
  errorEl.textContent = "";

  if (!locations.length) {
    errorEl.textContent =
      "先に地点データを読み込んでください。";
    return;
  }

  if (!("serial" in navigator)) {
    errorEl.textContent =
      "このブラウザはWeb Serial APIに対応していません。ChromeまたはEdgeを使用してください。";
    return;
  }

  if (serialRunning) return;

  try {
    // USB COMポートを選択
    serialPort = await navigator.serial.requestPort();

    // QZ1のポート速度
    await serialPort.open({
      baudRate: 115200
    });

    serialRunning = true;
    startBtn.disabled = true;
    stopBtn.disabled = false;

    statusEl.textContent = "QZ1からNMEAを受信しています…";

    serialReader = serialPort.readable.getReader();

    const decoder = new TextDecoder();
    let buffer = "";

    while (serialRunning) {
      const { value, done } = await serialReader.read();

      if (done) break;

      if (value) {
        buffer += decoder.decode(value, {
          stream: true
        });

        // 改行単位でNMEAを処理
        const lines = buffer.split(/\r?\n/);

        // まだ改行されていない末尾は保持
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("$")) {
            processNMEA(line);
          }
        }
      }
    }
  } catch (error) {
    errorEl.textContent =
      `シリアル接続エラー: ${error.message}`;

    statusEl.textContent = "測位エラー";
  } finally {
    serialRunning = false;

    if (serialReader) {
      try {
        serialReader.releaseLock();
      } catch (error) {
        console.warn(error);
      }

      serialReader = null;
    }

    if (serialPort) {
      try {
        await serialPort.close();
      } catch (error) {
        console.warn(error);
      }

      serialPort = null;
    }

    startBtn.disabled = locations.length === 0;
    stopBtn.disabled = true;
  }
});


// 測位停止
stopBtn.addEventListener("click", async () => {
  serialRunning = false;

  if (serialReader) {
    try {
      await serialReader.cancel();
    } catch (error) {
      console.warn(error);
    }
  }

  statusEl.textContent = "停止中";
});


// ページを離れる際にGPS監視と音声URLを片付ける
// ページを離れる際にシリアル接続と音声URLを片付ける
window.addEventListener("pagehide", () => {
  serialRunning = false;

  if (serialReader) {
    serialReader.cancel().catch(() => {});
  }

  revokeAudioUrls();
});