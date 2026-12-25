async function isSupportedStillImage(file) {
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
    const text = (offset) => String.fromCharCode(...bytes.subarray(offset, offset + 4));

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

const cropControl = name => document.getElementById('account-details-' + name);

monkey.prepareCrop = async () => {
  const input = cropControl('image-upload');
  const file = input.files[0];

  if (!file || file.size > 20 * 1024 * 1024) {
    return file ? 'image_too_large' : 'invalid_image';
  }

  try {
    if (!(await isSupportedStillImage(file))) {
      return 'invalid_image';
    }

    const bitmap = await createImageBitmap(file);

    if (bitmap.width > 16384 || bitmap.height > 16384 || bitmap.width * bitmap.height > 64000000 || !input.isConnected) {
      bitmap.close();
      return 'image_dimensions';
    }

    const canvas = cropControl('crop-stage');
    const slider = cropControl('crop-zoom');
    const context = canvas.getContext('2d');
    const size = Math.min(512, bitmap.width, bitmap.height);
    canvas.width = size;
    canvas.height = size;
    const base = size / Math.min(bitmap.width, bitmap.height);
    let offsetX = 0;
    let offsetY = 0;
    let zoom = 1;

    function redraw(dx = 0, dy = 0, requested = zoom) {
      zoom = Math.min(4, Math.max(1, requested));
      slider.value = String(zoom);
      const width = bitmap.width * base * zoom;
      const height = bitmap.height * base * zoom;
      const limitX = (width - size) / 2;
      const limitY = (height - size) / 2;
      offsetX = Math.max(-limitX, Math.min(limitX, offsetX + dx));
      offsetY = Math.max(-limitY, Math.min(limitY, offsetY + dy));
      context.clearRect(0, 0, size, size);
      context.drawImage(bitmap, offsetX - limitX, offsetY - limitY, width, height);
    }

    slider.oninput = () => redraw(0, 0, Number(slider.value));
    cropControl('crop-zoom-in').onclick = () => redraw(0, 0, zoom + 0.1);
    cropControl('crop-zoom-out').onclick = () => redraw(0, 0, zoom - 0.1);
    canvas.onpointerdown = event => canvas.setPointerCapture(event.pointerId);
    canvas.onpointermove = event => {
      if (canvas.hasPointerCapture(event.pointerId)) {
        const scale = size / canvas.clientWidth;
        redraw(event.movementX * scale, event.movementY * scale);
      }
    };
    canvas.onkeydown = event => {
      const movement = {
        ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8],
        '+': [0, 0, zoom + 0.1], '-': [0, 0, zoom - 0.1]
      }[event.key];

      if (movement) {
        event.preventDefault();
        redraw(...movement);
      }
    };
    canvas.releaseBitmap = () => bitmap.close();
    redraw();
    return null;
  } catch {
    return 'invalid_image';
  } finally {
    input.value = '';
  }
};

monkey.discardCrop = () => cropControl('crop-stage').releaseBitmap?.();

monkey.applyCrop = async () => {
  const canvas = cropControl('crop-stage');
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  monkey.discardCrop();

  if (!blob) {
    throw new Error('Image encoding failed');
  }

  URL.revokeObjectURL(canvas.preview);
  canvas.upload = blob;
  canvas.preview = URL.createObjectURL(blob);
  canvas.closest('dialog').addEventListener('close', () => URL.revokeObjectURL(canvas.preview), {once: true});
  return canvas.preview;
};

monkey.saveImage = (id, remove) => monkey.send(
  '/api/accounts/' + encodeURIComponent(id) + '/image',
  remove ? 'DELETE' : 'PUT',
  remove ? {} : cropControl('crop-stage').upload
);
