export async function isSupportedStillImage(file: File): Promise<boolean> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const data = new DataView(bytes.buffer);

  if (file.type === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (file.type === 'image/png') {
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

    if (!signature.every((value, index) => bytes[index] === value)) {
      return false;
    }

    for (let offset = 8; offset + 12 <= bytes.length;) {
      const length = data.getUint32(offset);
      const end = offset + 12 + length;
      const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));

      if (end > bytes.length || ['acTL', 'fcTL', 'fdAT'].includes(type)) {
        return false;
      }

      if (type === 'IEND') {
        return length === 0;
      }

      offset = end;
    }

    return false;
  }

  if (file.type === 'image/webp') {
    const text = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));

    if (bytes.length < 12 || text(0) !== 'RIFF' || text(8) !== 'WEBP') {
      return false;
    }

    const end = 8 + data.getUint32(4, true);

    if (end < 12 || end > bytes.length) {
      return false;
    }

    for (let offset = 12; offset + 8 <= end;) {
      const type = text(offset);
      const length = data.getUint32(offset + 4, true);
      const next = offset + 8 + length + (length % 2);

      if (
        next > end ||
        type === 'ANIM' ||
        type === 'ANMF' ||
        (type === 'VP8X' && (length < 10 || (bytes[offset + 8] & 0x02) !== 0))
      ) {
        return false;
      }

      offset = next;
    }

    return true;
  }

  return false;
}
