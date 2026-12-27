// **SHA-256 لنصٍّ قصير** — يحتاجه `lib/crash-reports` المنقولُ ليُرسل بصمةَ معرّف الجهاز لا المعرّفَ نفسَه (`crypto.subtle` في المتصفّح)،
// ومحرّكُ React Native لا يوفّرها. **لا مكتبةَ أصليّةً لأجل سطر**: الخوارزميّةُ ثابتةٌ منشورة (FIPS 180-4)، ويُفحص ناتجُها على مثالها
// المعروف عند أوّل استعمال (`install`): ناتجٌ يخالفه ⇐ لا تُركَّب، فلا يُرسل تقريرٌ بدل أن يُرسل خطأ.

/** كسورُ الجذور للأعداد الأوّليّة الأولى — تُحسب ولا تُنسخ بيد */
function fractions(count: number, power: number): number[] {
  const out: number[] = [];
  for (let n = 2; out.length < count; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) {
      if (n % d === 0) {
        prime = false;
        break;
      }
    }
    if (prime) {
      const root = Math.pow(n, power);
      out.push(((root - Math.floor(root)) * 0x100000000) | 0);
    }
  }
  return out;
}

const K = fractions(64, 1 / 3);
const H0 = fractions(8, 1 / 2);

export function sha256(data: Uint8Array): Uint8Array {
  const length = data.length;
  const blocks = ((length + 8) >> 6) + 1;
  const bytes = new Uint8Array(blocks * 64);
  bytes.set(data);
  bytes[length] = 0x80;
  const view = new DataView(bytes.buffer);
  view.setUint32(bytes.length - 8, Math.floor(length / 0x20000000));
  view.setUint32(bytes.length - 4, length << 3);

  const h = H0.slice();
  const w = new Int32Array(64);
  const at = (list: ArrayLike<number>, i: number): number => list[i] ?? 0;
  const turn = (x: number, by: number): number => (x >>> by) | (x << (32 - by));
  for (let block = 0; block < blocks; block++) {
    for (let i = 0; i < 16; i++) w[i] = view.getInt32(block * 64 + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = at(w, i - 15);
      const b = at(w, i - 2);
      const s0 = turn(a, 7) ^ turn(a, 18) ^ (a >>> 3);
      const s1 = turn(b, 17) ^ turn(b, 19) ^ (b >>> 10);
      w[i] = (at(w, i - 16) + s0 + at(w, i - 7) + s1) | 0;
    }
    const v = h.slice();
    for (let i = 0; i < 64; i++) {
      const e = at(v, 4);
      const a = at(v, 0);
      const t1 = (at(v, 7) + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & at(v, 5)) ^ (~e & at(v, 6))) + at(K, i) + at(w, i)) | 0;
      const t2 = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & at(v, 1)) ^ (a & at(v, 2)) ^ (at(v, 1) & at(v, 2)))) | 0;
      v.pop();
      v.unshift((t1 + t2) | 0);
      v[4] = (at(v, 4) + t1) | 0;
    }
    for (let i = 0; i < 8; i++) h[i] = (at(h, i) + at(v, i)) | 0;
  }

  const out = new Uint8Array(32);
  const result = new DataView(out.buffer);
  h.forEach((value, i) => result.setInt32(i * 4, value));
  return out;
}

/** `sha256("abc")` — المثالُ المنشورُ مع المواصفة */
export function sha256Works(): boolean {
  const hex = Array.from(sha256(new Uint8Array([97, 98, 99])))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return hex === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
}
