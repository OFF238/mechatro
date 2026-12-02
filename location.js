let serialPort = null;
let serialReader = null;
let serialRunning = false;

// 登録済み地点と音声ファイル
const locations = [];
const audioAssets = new Map();

// 現在地モニターの表示
const latitude = document.getElementById("latitude");
const longitude = document.getElementById("longitude");
const accuracy = document.getElementById("accuracy");
const updatedAt = document.getElementById("updatedAt");
const status = document.getElementById("status");

// ボタン
const startButton = document.getElementById("startButton");
const stopButton = document.getElementById("stopButton");
const addButton = document.getElementById("addButton");
const saveButton = document.getElementById("saveButton");

// 地点登録欄
const locationName = document.getElementById("locationName");
const audioFileInput = document.getElementById("audioFile");
const listStatus = document.getElementById("listStatus");
const locationsList = document.getElementById("locationsList");
const saveStatus = document.getElementById("saveStatus");

let bleDevice = null;
let bleServer = null;
let bleCharacteristic = null;
let bleRunning = false;

const BLE_SERVICE_UUID =
  "0000fc00-b8a4-4078-874c-14efbd4b510a";

const BLE_CHARACTERISTIC_UUID =
  "0000fc12-b8a4-4078-874c-14efbd4b510a";

const bleStartButton =
  document.getElementById("bleStartButton");
// 測位開始
// NMEAの緯度・経度を十進数に変換
function nmeaToDecimal(value, direction) {
  if (!value) return null;

  // 緯度は度2桁、経度は度3桁
  const degreeLength =
    direction === "N" || direction === "S" ? 2 : 3;

  const degrees = Number(value.slice(0, degreeLength));
  const minutes = Number(value.slice(degreeLength));

  if (!Number.isFinite(degrees) || !Number.isFinite(minutes)) {
    return null;
  }

  let result = degrees + minutes / 60;

  if (direction === "S" || direction === "W") {
    result = -result;
  }

  return result;
}


// NMEAの1行を解析
function processNMEA(line) {
  const fields = line.trim().split(",");
  const sentence = fields[0] || "";

  // GGA以外は今回使用しない
  if (!sentence.endsWith("GGA")) return;

  // GGAの測位品質
  // 0は未測位
  const quality = Number(fields[6]);

  if (!quality) {
    status.textContent = "NMEAを受信していますが、まだ測位できていません。";
    return;
  }

  const lat = nmeaToDecimal(fields[2], fields[3]);
  const lng = nmeaToDecimal(fields[4], fields[5]);

  if (lat === null || lng === null) return;

  // 画面の緯度・経度を更新
  latitude.textContent = lat.toFixed(7) + "°";
  longitude.textContent = lng.toFixed(7) + "°";

  // GGAの8番目の値はHDOP
  // HDOPはメートル単位の誤差ではないため、単位を区別して表示
  const hdop = Number(fields[8]);

  accuracy.textContent = Number.isFinite(hdop)
    ? "HDOP " + hdop
    : "不明";

  updatedAt.textContent = new Date().toLocaleString("ja-JP");
status.textContent = "NMEA測位中";
}
// Bluetooth受信データのバッファ
let bleBuffer = "";

// BLE通知の受信回数
let bleNotifyCount = 0;

// NMEAデータを改行単位で処理
function consumeNmeaText(text) {
  bleBuffer += text;

  const lines = bleBuffer.split(/\r?\n/);

  // 最後の未完成行は次の受信まで保持
  bleBuffer = lines.pop() || "";

  for (const line of lines) {
    const sentence = line.trim();

    if (!sentence.startsWith("$")) continue;

    console.log("BLE NMEA:", sentence);

    if (sentence.endsWith("GGA")) {
      processNMEA(sentence);
    } else {
      status.textContent =
        "Bluetooth受信中：NMEAデータを受信しています。GGA待ち";
    }
  }
}

// Bluetooth接続
bleStartButton.addEventListener("click", async () => {

  if (!navigator.bluetooth) {
    status.textContent =
      "このブラウザはWeb Bluetoothに対応していません。";
    return;
  }

  if (serialRunning || bleRunning) {
    status.textContent = "すでに測位中です。";
    return;
  }

  try {
    status.textContent = "QZ1 LEを検索しています...";

    // QZ1 LEを検索
    bleDevice = await navigator.bluetooth.requestDevice({
      filters: [
        { namePrefix: "QZ1LE-" }
      ],
      optionalServices: [BLE_SERVICE_UUID]
    });

    // 切断された場合の処理
    bleDevice.addEventListener(
      "gattserverdisconnected",
      () => {
        bleRunning = false;
        bleCharacteristic = null;
        bleServer = null;
        bleBuffer = "";

        bleStartButton.disabled = false;
        startButton.disabled = false;
        stopButton.disabled = true;

        status.textContent =
          "Bluetooth接続が切断されました。";
      }
    );

    // GATTサーバーへ接続
    bleServer = await bleDevice.gatt.connect();

    // サービスを取得
    const service =
      await bleServer.getPrimaryService(
        BLE_SERVICE_UUID
      );

    // データ受信用Characteristicを取得
    bleCharacteristic =
      await service.getCharacteristic(
        BLE_CHARACTERISTIC_UUID
      );

    // 受信データの文字コード変換器
    const decoder = new TextDecoder("utf-8");

    // 通知を受信したときの処理
//     bleCharacteristic.addEventListener(
//   "characteristicvaluechanged",
//   event => {
//     const value = event.target.value;

//         bleNotifyCount++;

//     const text = decoder.decode(
//       value,
//       { stream: true }
//     );

//     console.log(
//       "BLE通知受信:",
//       bleNotifyCount,
//       "回",
//       value.byteLength,
//       "bytes",
//       text
//     );

//     status.textContent =
//       "Bluetooth通知受信：" +
//       bleNotifyCount +
//       "回 / " +
//       value.byteLength +
//       " bytes / " +
//       JSON.stringify(text.slice(0, 60));

//     consumeNmeaText(text);
//   }
// );

// await bleCharacteristic.startNotifications();

// console.log("Notify開始成功");
// console.log("Characteristic UUID:",
//   bleCharacteristic.uuid
// );

bleCharacteristic.addEventListener(
  "characteristicvaluechanged",
  event => {
    const value = event.target.value;

    console.log("BLE通知を受信！");
    console.log("受信バイト数:", value.byteLength);

    console.log(
      "受信HEX:",
      Array.from(
        new Uint8Array(
          value.buffer,
          value.byteOffset,
          value.byteLength
        )
      )
      .map(b => b.toString(16).padStart(2, "0"))
      .join(" ")
    );
  }
);

await bleCharacteristic.startNotifications();

console.log("Notify開始成功");

bleRunning = true;
bleBuffer = "";

bleStartButton.disabled = true;
startButton.disabled = true;
stopButton.disabled = false;

status.textContent =
  "Notify開始成功。データ受信を待っています...";

  } catch (error) {

    console.error("Bluetooth接続エラー:", error);

    status.textContent =
      "Bluetooth接続エラー：" + error.message;

    bleRunning = false;
    bleCharacteristic = null;

    if (bleDevice && bleDevice.gatt.connected) {
      bleDevice.gatt.disconnect();
    }

    bleStartButton.disabled = false;
    startButton.disabled = false;
    stopButton.disabled = true;
  }
});


// 測位開始
startButton.addEventListener("click", async function () {
  if (!("serial" in navigator)) {
    status.textContent =
      "このブラウザはWeb Serial APIに対応していません。";
    return;
  }

if (serialRunning || bleRunning) return;

  try {
    // 接続するUSB COMポートを選択
    serialPort = await navigator.serial.requestPort();

    // ポート速度115200 baudで開く
    await serialPort.open({
      baudRate: 115200
    });

serialRunning = true;

startButton.disabled = true;
bleStartButton.disabled = true;
stopButton.disabled = false;

    status.textContent = "COMポートからNMEAを受信しています…";

    serialReader = serialPort.readable.getReader();

    const decoder = new TextDecoder();
    let buffer = "";

    while (serialRunning) {
      const { value, done } = await serialReader.read();

      if (done) break;

      if (value) {
        buffer += decoder.decode(value, { stream: true });

        // NMEAは改行単位で処理する
        const lines = buffer.split(/\r?\n/);

        // 最後の未完成行は次回の受信まで保持
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("$")) {
            processNMEA(line);
          }
        }
      }
    }
  } catch (error) {
    status.textContent =
      "シリアル接続エラー: " + error.message;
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

startButton.disabled = false;
bleStartButton.disabled = false;
stopButton.disabled = true;
  }
});


// 測位停止（USB・Bluetooth共通）
stopButton.addEventListener("click", async function () {

  // USB測位を停止
  serialRunning = false;

  if (serialReader) {
    try {
      await serialReader.cancel();
    } catch (error) {
      console.warn(error);
    }
  }

  // Bluetooth測位を停止
  bleRunning = false;

  if (bleCharacteristic) {
    try {
      await bleCharacteristic.stopNotifications();
    } catch (error) {
      console.warn(error);
    }
  }

  // Bluetooth切断
  if (bleDevice && bleDevice.gatt.connected) {
    bleDevice.gatt.disconnect();
  }

  bleCharacteristic = null;
  bleServer = null;
  bleDevice = null;
  bleBuffer = "";

  // ボタン状態を戻す
  startButton.disabled = false;
  bleStartButton.disabled = false;
  stopButton.disabled = true;

  status.textContent = "測位を停止しました。";
});

// 現在地を登録
// 画面に表示されている現在地を登録
addButton.addEventListener("click", function () {
  const name = locationName.value.trim();

  if (!name) {
    listStatus.textContent = "地点名を入力してください。";
    locationName.focus();
    return;
  }

  // GPSを再取得せず、画面に表示済みの値を使う
  const latText = latitude.textContent.replace("°", "").trim();
  const lngText = longitude.textContent.replace("°", "").trim();
  const accuracyText = accuracy.textContent
    .replace("約", "")
    .replace("m", "")
    .trim();

  const lat = Number(latText);
  const lng = Number(lngText);
  const accuracyValue = Number(accuracyText);

  if (
    latText === "---" ||
    lngText === "---" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    listStatus.textContent =
      "現在地がまだ表示されていません。先に「測位開始」を押してください。";
    return;
  }

  const id = Date.now();

locations.push({
  name: name,
  latitude: lat,
  longitude: lng,
  audioFile: null
});

  renderLocations();

  locationName.value = "";

  listStatus.textContent = `「${name}」を登録しました。`;
});

// 登録地点を画面に表示
function renderLocations() {
  locationsList.innerHTML = "";

  locations.forEach(function (location) {
    const item = document.createElement("li");

    item.textContent =
  `${location.name}：緯度 ${location.latitude.toFixed(7)}°、` +
  `経度 ${location.longitude.toFixed(7)}°`;

    locationsList.appendChild(item);
  });

  if (locations.length === 0) {
    listStatus.textContent = "まだ地点は登録されていません。";
  } else {
    saveButton.disabled = false;
  }
}

// ZIPで保存
saveButton.addEventListener("click", async function () {
  if (typeof JSZip === "undefined") {
    saveStatus.textContent = "ZIPライブラリを読み込めません。";
    return;
  }

  if (locations.length === 0) {
    saveStatus.textContent = "保存する地点がありません。";
    return;
  }

  saveButton.disabled = true;
  saveStatus.textContent = "ZIPを作成しています…";

  try {
    const zip = new JSZip();

zip.file(
  "locations.json",
  JSON.stringify(locations, null, 2)
);

    for (const [path, file] of audioAssets.entries()) {
      zip.file(path, file);
    }

    const blob = await zip.generateAsync({
      type: "blob"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "locations.zip";

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

    saveStatus.textContent = "ZIPを保存しました。";
  } catch (error) {
    console.error(error);
    saveStatus.textContent = "ZIPの作成に失敗しました。";
  } finally {
    saveButton.disabled = locations.length === 0;
  }
});

// 初期表示
saveButton.disabled = true;