/** Non-destructive crop → rotate → resize, with no intermediate full-size canvas. */
export class PhotoEditor {
  constructor() {
    this.loadVersion = 0;
    this.reset();
  }

  reset() {
    this.rotation = 0;
    this.zoom = 1;
    this.crop = { x: 0, y: 0, w: 1, h: 1 };
  }

  async load(source) {
    const version = ++this.loadVersion;
    const local = typeof source !== 'string';
    const url = local ? URL.createObjectURL(source) : source;
    try {
      const decoded = new Image();
      decoded.crossOrigin = 'anonymous';
      decoded.src = url;
      await decoded.decode();
      // A slower earlier upload must not overwrite the latest photo.
      if (version !== this.loadVersion) return false;
      this.image = decoded;
      this.reset();
      return true;
    } finally {
      if (local) URL.revokeObjectURL(url);
    }
  }

  rotate() { this.rotation = (this.rotation + 90) % 360; }

  setCrop(c) {
    if (!c || !['x', 'y', 'w', 'h'].every(key => Number.isFinite(c[key]))) {
      throw new TypeError('자르기 좌표는 유한한 수치여야 합니다.');
    }
    const x = Math.max(0, Math.min(.95, c.x));
    const y = Math.max(0, Math.min(.95, c.y));
    this.crop = { x, y, w: Math.max(.05, Math.min(1 - x, c.w)), h: Math.max(.05, Math.min(1 - y, c.h)) };
  }

  render(canvas, { width = 700, height = 800, fit = 'contain', background = '#ffffff' } = {}) {
    if (!this.image) throw new Error('사진을 먼저 선택하세요.');
    if (![width, height].every(v => Number.isInteger(v) && v > 0 && v <= 8192) || width * height > 32_000_000) {
      throw new RangeError('출력 크기는 한 변 8192px 이하, 총 3200만 픽셀 이하의 양의 정수여야 합니다.');
    }
    if (!['contain', 'cover', 'stretch'].includes(fit)) throw new TypeError('알 수 없는 맞춤 방식입니다.');
    if (!Number.isFinite(this.zoom) || this.zoom < .25 || this.zoom > 4) throw new RangeError('확대율은 0.25~4 사이여야 합니다.');
    if (![0, 90, 180, 270].includes(this.rotation)) throw new RangeError('회전은 90도 단위여야 합니다.');
    this.setCrop(this.crop);
    canvas.width = width;
    canvas.height = height;
    const im = this.image, c = this.crop;
    const sw = im.naturalWidth * c.w, sh = im.naturalHeight * c.h;
    const quarter = this.rotation % 180 !== 0;
    const rw = quarter ? sh : sw, rh = quarter ? sw : sh;
    let sx = width / rw, sy = height / rh;
    if (fit !== 'stretch') sx = sy = (fit === 'cover' ? Math.max : Math.min)(sx, sy);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(sx * this.zoom, sy * this.zoom);
    ctx.rotate(this.rotation * Math.PI / 180);
    ctx.drawImage(im, im.naturalWidth * c.x, im.naturalHeight * c.y, sw, sh, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();
    return canvas;
  }

  toDataURL(options) {
    return this.render(document.createElement('canvas'), options).toDataURL('image/png');
  }
}
