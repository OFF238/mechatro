const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

// QZ1のCOMポートを指定
const port = new SerialPort({
    path: 'COM3',
    baudRate: 115200,
    dataBits: 8,
    stopBits: 1,
    parity: 'none'
});

// 1行ずつデータを読み取る
const parser = port.pipe(
    new ReadlineParser({ delimiter: '\r\n' })
);

// データ受信
parser.on('data', (data) => {
    console.log(data);
});

// 接続エラー
port.on('error', (err) => {
    console.error('通信エラー:', err.message);
});