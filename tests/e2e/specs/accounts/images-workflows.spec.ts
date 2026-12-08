import { crc32 } from 'node:zlib';

import { test, expect, bootstrapManager, credentials, createUser, csrfWrite, login } from '../../fixtures';
import { picture } from '../../helpers/images';

test.use({ ignoreHTTPSErrors: true });

function animatedPng(png: Buffer): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const name = Buffer.from(type, 'ascii');
    const length = Buffer.alloc(4);
    const checksum = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
    return Buffer.concat([length, name, data, checksum]);
  };
  const frames = Buffer.alloc(8);
  frames.writeUInt32BE(2);
  const frame = (sequence: number): Buffer => {
    const data = Buffer.alloc(26);
    data.writeUInt32BE(sequence);
    data.writeUInt32BE(16, 4);
    data.writeUInt32BE(16, 8);
    data.writeUInt16BE(1, 20);
    data.writeUInt16BE(10, 22);
    return chunk('fcTL', data);
  };
  const imageData: Buffer[] = [];

  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);

    if (png.toString('ascii', offset + 4, offset + 8) === 'IDAT') {
      imageData.push(png.subarray(offset + 8, offset + 8 + length));
    }

    offset += length + 12;
  }

  const sequence = Buffer.alloc(4);
  sequence.writeUInt32BE(2);
  const data = Buffer.concat(imageData);

  return Buffer.concat([
    png.subarray(0, 33),
    chunk('acTL', frames),
    frame(0),
    chunk('IDAT', data),
    frame(1),
    chunk('fdAT', Buffer.concat([sequence, data])),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function animatedWebp(webp: Buffer): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const length = Buffer.alloc(4);
    length.writeUInt32LE(data.length);
    return Buffer.concat([Buffer.from(type, 'ascii'), length, data, Buffer.alloc(data.length % 2)]);
  };
  let encodedFrame: Buffer | null = null;

  for (let offset = 12; offset + 8 <= webp.length;) {
    const length = webp.readUInt32LE(offset + 4);
    const type = webp.toString('ascii', offset, offset + 4);
    const next = offset + 8 + length + length % 2;

    if (type === 'VP8 ' || type === 'VP8L') {
      encodedFrame = webp.subarray(offset, next);
      break;
    }

    offset = next;
  }

  if (!encodedFrame) {
    throw new Error('WebP fixture has no encoded frame');
  }

  const extended = Buffer.alloc(10);
  extended[0] = 0x02;
  extended.writeUIntLE(15, 4, 3);
  extended.writeUIntLE(15, 7, 3);
  const frame = Buffer.alloc(16);
  frame.writeUIntLE(15, 6, 3);
  frame.writeUIntLE(15, 9, 3);
  frame.writeUIntLE(100, 12, 3);
  const content = Buffer.concat([
    Buffer.from('WEBP', 'ascii'),
    chunk('VP8X', extended),
    chunk('ANIM', Buffer.alloc(6)),
    chunk('ANMF', Buffer.concat([frame, encodedFrame])),
    chunk('ANMF', Buffer.concat([frame, encodedFrame])),
  ]);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(content.length);
  return Buffer.concat([Buffer.from('RIFF', 'ascii'), size, content]);
}

test('account image upload, replacement, removal and fallback', async ({ page, instance }) => {
  const request = page.request;
  const manager = bootstrapManager(instance);

  await login(request, manager);

  const created = await csrfWrite(request, 'POST', '/api/accounts', { name: 'Image account' });
  const account = await created.json();
  const path = `/api/accounts/${account.id}`;

  const labels = {
    change: 'Change image of Image account',
    dialog: 'Account image',
    upload: 'Upload image',
    save: 'Save',
    cancel: 'Cancel',
    remove: 'Remove image',
  };
  const errors: string[] = [];

  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto(`/accounts/${account.id}`);

  const avatar = page.locator('#account-details-avatar');
  const dialog = page.locator('#account-details-image-dialog');
  const edit = page.locator('#account-details-image-edit');
  const upload = page.locator('#account-details-image-upload');
  const preview = page.locator('#account-details-image-preview img');
  const save = page.locator('#account-details-image-save');
  const crop = page.locator('#account-details-crop-stage');
  const apply = page.locator('#account-details-crop-apply');
  const discard = page.locator('#account-details-crop-discard');
  const png = await picture(page);

  await expect(avatar).toHaveText('I');
  await expect(edit).toHaveAccessibleName(labels.change);

  const badge = page.locator('#account-details-image-edit-badge');

  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') {
      await expect(page.locator('#shell-user-toggle')).toBeEnabled();
      await page.locator('#shell-user-toggle').click();
      await page.locator('#shell-user-menu-dark-mode').click();
      await page.keyboard.press('Escape');
    }

    await expect(page.locator('html')).toHaveAttribute('tuiTheme', theme);
    await expect(badge).toHaveCSS('border-top-width', '0px');
    await expect(badge).toHaveCSS('border-right-width', '0px');
    await expect(badge).toHaveCSS('border-bottom-width', '0px');
    await expect(badge).toHaveCSS('border-left-width', '0px');
    await expect(badge).toHaveCSS('border-radius', '50%');
    await expect(badge).toHaveCSS('width', '26px');
    await expect(badge).toHaveCSS('height', '26px');
    await expect(badge).toHaveCSS('align-items', 'center');
    await expect(badge).toHaveCSS('justify-items', 'center');

    const colors = await badge.evaluate((element) => {
      const reference = document.createElement('span');

      reference.style.backgroundColor = 'var(--surface-panel)';
      element.after(reference);

      const actual = getComputedStyle(element).backgroundColor;
      const expected = getComputedStyle(reference).backgroundColor;

      reference.remove();

      return { actual, expected };
    });

    expect(colors.actual).toBe(colors.expected);

    await page.screenshot({ path: test.info().outputPath(`image-badge-${theme}.png`), fullPage: true });
  }

  await edit.click();

  await expect(dialog).toHaveAccessibleName(labels.dialog);
  await expect(upload).toHaveAccessibleName(labels.upload);
  await expect(save).toHaveText(labels.save);

  await upload.setInputFiles({ name: '../../image.png', mimeType: 'image/png', buffer: png });

  await expect(crop).toBeVisible();
  await expect(crop).toHaveAccessibleName('Crop area');
  await discard.click();

  await expect(upload).toBeFocused();
  await expect(save).toBeDisabled();
  await upload.setInputFiles({ name: '../../image.png', mimeType: 'image/png', buffer: png });
  await expect(crop).toBeVisible();
  await apply.click();
  await expect(preview).toBeVisible();

  await page.screenshot({ path: test.info().outputPath('image-dialog.png'), fullPage: true });

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.locator('#account-details-image-cancel')).toHaveText(labels.cancel);

  await page.locator('#account-details-image-cancel').click();

  await expect(avatar).toHaveText('I');

  await edit.click();
  await upload.setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: await picture(page, 513, 1) });

  await expect(crop).toBeVisible();
  await discard.click();
  await upload.setInputFiles({ name: 'too-wide.png', mimeType: 'image/png', buffer: await picture(page, 16385, 1) });

  await expect(page.locator('#account-details-image-error')).toContainText('16,384');

  await upload.setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: png });

  await expect(crop).toBeVisible();
  await apply.click();
  await expect(preview).toBeVisible();

  await page.route(`**${path}/image`, (route) => route.abort('failed'), { times: 1 });
  await save.click();

  await expect(page.locator('#account-details-image-error')).toBeVisible();
  await expect(preview).toBeVisible();
  await expect(save).toBeEnabled();
  await save.click();

  await expect(dialog).not.toBeVisible();
  await expect(avatar.locator('img')).toBeVisible();
  await expect.poll(() => avatar.locator('img').evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBe(512);

  await page.reload();

  await expect(avatar.locator('img')).toBeVisible();

  await page.goto('/');

  await expect(page.getByTestId('account-card').locator('img')).toBeVisible();

  await page.goto('/accounts');

  await expect(page.getByTestId('account-row-link').locator('img')).toBeVisible();

  await page.goto(`/accounts/${account.id}`);
  await edit.click();
  await upload.setInputFiles({
    name: 'replacement.webp',
    mimeType: 'image/webp',
    buffer: await picture(page, 80, 40, 'image/webp', '#17855a'),
  });

  await expect(crop).toBeVisible();
  await apply.click();
  await expect(preview).toBeVisible();

  await save.click();

  await expect(dialog).not.toBeVisible();
  await expect.poll(async () => avatar.locator('img').evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBe(40);

  const member = await createUser(request, 'image-member', 'Image Member', 'Member');
  expect((await csrfWrite(request, 'PUT', `/api/users/${member.profile.id}/account-assignments`, { accountIds: [account.id] })).status()).toBe(200);

  await login(request, member.account);

  const permanent = credentials('image-member');

  await csrfWrite(request, 'POST', '/api/auth/password', { currentPassword: member.account.password, newPassword: permanent.password });
  await login(request, permanent);
  await page.reload();

  await expect(avatar.locator('img')).toBeVisible();
  await expect(edit).toHaveCount(0);

  await login(request, manager);
  await page.reload();
  await page.route(`**${path}/image?*`, (route) => route.fulfill({ status: 404 }));
  await page.reload();

  await expect(avatar).toHaveText('I');

  await page.unroute(`**${path}/image?*`);
  await page.reload();
  await edit.click();

  await expect(page.locator('#account-details-image-remove')).toHaveText(labels.remove);

  await page.locator('#account-details-image-remove').click();
  await save.click();

  await expect(dialog).not.toBeVisible();
  await expect(avatar).toHaveText('I');

  await page.reload();

  await expect(avatar).toHaveText('I');
  expect(errors).toEqual([]);
});

test('crop controls select and persist the intended image area', async ({ page, instance }) => {
  const request = page.request;
  await login(request, bootstrapManager(instance));

  const created = await csrfWrite(request, 'POST', '/api/accounts', { name: 'Crop account' });
  const account = await created.json();

  await page.goto(`/accounts/${account.id}`);
  await expect(page.locator('#account-details-image-edit')).toBeEnabled();
  await page.locator('#account-details-image-edit').click();

  const wide = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 200;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, 200, 200);
    context.fillStyle = '#0000ff';
    context.fillRect(200, 0, 200, 200);
    return canvas.toDataURL('image/png').split(',')[1];
  });

  await page.locator('#account-details-image-upload').setInputFiles({
    name: 'wide.png', mimeType: 'image/png', buffer: Buffer.from(wide, 'base64'),
  });

  const stage = page.locator('#account-details-crop-stage');
  const zoom = page.locator('#account-details-crop-zoom');
  const image = stage.locator('img');

  await expect(stage).toBeFocused();
  await expect(zoom).toHaveAccessibleName('Zoom');
  await page.locator('#account-details-crop-zoom-in').click();
  await expect(zoom).toHaveValue('1.1');
  await page.locator('#account-details-crop-zoom-out').click();
  await expect(zoom).toHaveValue('1');
  await zoom.focus();
  await page.keyboard.press('ArrowRight');
  await expect(zoom).toHaveValue('1.01');
  await page.keyboard.press('Home');
  await expect(zoom).toHaveValue('1');
  await stage.focus();

  const before = await image.evaluate((element) => element.style.left);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => image.evaluate((element) => element.style.left)).not.toBe(before);
  await page.keyboard.press('+');
  await expect(zoom).toHaveValue('1.1');
  await page.keyboard.press('-');
  await expect(zoom).toHaveValue('1');

  const bounds = await stage.boundingBox();

  if (!bounds) {
    throw new Error('Crop stage has no bounds');
  }

  if (test.info().project.name === 'mobile') {
    const session = await page.context().newCDPSession(page);
    const y = bounds.y + bounds.height / 2;
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bounds.x + bounds.width / 2, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: bounds.x + bounds.width - 1, y }] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
  } else {
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width, bounds.y + bounds.height / 2);
    await page.mouse.up();
  }
  await page.locator('#account-details-crop-apply').click();
  await page.locator('#account-details-image-save').click();
  await expect(page.locator('#account-details-image-dialog')).not.toBeVisible();

  const result = await page.evaluate(async (id) => {
    const response = await fetch(`/api/accounts/${id}/image`);
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const pixel = Array.from(context.getImageData(Math.floor(bitmap.width / 2), Math.floor(bitmap.height / 2), 1, 1).data);
    return { width: bitmap.width, height: bitmap.height, pixel };
  }, account.id);

  expect([result.width, result.height]).toEqual([200, 200]);
  expect(result.pixel).toEqual([255, 0, 0, 255]);

  await page.locator('#account-details-image-edit').click();
  await page.locator('#account-details-image-upload').setInputFiles({
    name: 'wide.png', mimeType: 'image/png', buffer: Buffer.from(wide, 'base64'),
  });
  await expect(stage).toBeVisible();
  await page.locator('#account-details-crop-discard').click();
  await expect(page.locator('#account-details-image-preview img')).toBeVisible();
  await expect(page.locator('#account-details-image-save')).toBeDisabled();
});

test('crop selection rejects animated and mislabelled sources', async ({ page, instance }) => {
  const request = page.request;
  await login(request, bootstrapManager(instance));

  const created = await csrfWrite(request, 'POST', '/api/accounts', { name: 'Invalid image account' });
  const account = await created.json();

  await page.goto(`/accounts/${account.id}`);
  await expect(page.locator('#account-details-image-edit')).toBeEnabled();
  await page.locator('#account-details-image-edit').click();

  const png = await picture(page, 16, 16);
  const animations = [
    { name: 'animated.png', type: 'image/png', data: animatedPng(png) },
    { name: 'animated.webp', type: 'image/webp', data: animatedWebp(await picture(page, 16, 16, 'image/webp')) },
  ];
  const upload = page.locator('#account-details-image-upload');
  const error = page.locator('#account-details-image-error');

  for (const animation of animations) {
    const decodable = await page.evaluate(async ({ data, type }) => {
      const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)], { type }));
      bitmap.close();
      return true;
    }, { data: Array.from(animation.data), type: animation.type });

    expect(decodable).toBe(true);
    await upload.setInputFiles({ name: animation.name, mimeType: animation.type, buffer: animation.data });
    await expect(error).toContainText('non-animated');
    await expect(page.locator('#account-details-crop-stage')).toHaveCount(0);
  }

  await upload.setInputFiles({ name: 'wrong.jpg', mimeType: 'image/jpeg', buffer: png });
  await expect(error).toContainText('non-animated');
  await expect(page.locator('#account-details-image-save')).toBeDisabled();
});
