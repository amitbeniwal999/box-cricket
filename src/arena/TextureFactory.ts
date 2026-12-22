import * as THREE from 'three';

export class TextureFactory {
  public static createTurfTexture(primary: string, secondary: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    const stripeCount = 8;
    const stripeH = canvas.height / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? primary : secondary;
      ctx.fillRect(0, i * stripeH, canvas.width, stripeH);
    }

    // Subtle synthetic grass grain
    for (let i = 0; i < 16000; i++) {
      const x = Math.random() * canvas.width;
      const y = Math.random() * canvas.height;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.055)';
      ctx.fillRect(x, y, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public static createPitchTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#c8a97b');
    grad.addColorStop(0.5, '#d7bc91');
    grad.addColorStop(1, '#c5a576');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 1024);

    // Rolled clay texture speckles
    for (let i = 0; i < 14000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 1024;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(130,96,52,0.08)' : 'rgba(255,245,220,0.08)';
      ctx.fillRect(x, y, 2, 3);
    }

    // Popping creases & wide tramlines
    ctx.fillStyle = '#ffffff';
    // Bowler crease (top of canvas) & batter crease (bottom)
    ctx.fillRect(16, 128, 480, 12);
    ctx.fillRect(16, 884, 480, 12);
    // Return creases
    ctx.fillRect(58, 36, 10, 104);
    ctx.fillRect(444, 36, 10, 104);
    ctx.fillRect(58, 884, 10, 104);
    ctx.fillRect(444, 884, 10, 104);

    // Wide guideline markers
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(92, 830, 6, 54);
    ctx.fillRect(414, 830, 6, 54);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public static createNetTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(220, 238, 255, 0.36)';
    ctx.lineWidth = 2;
    const step = 32;
    for (let i = -256; i <= 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(i, 256);
      ctx.lineTo(i + 256, 0);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 6);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public static createZoneBannerTexture(
    title: string,
    sub: string,
    accentColor: string
  ): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 192;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#0c1626';
    ctx.fillRect(0, 0, 1024, 192);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, 1024, 14);
    ctx.fillRect(0, 178, 1024, 14);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 512, 92);

    ctx.fillStyle = accentColor;
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(sub, 512, 146);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
}
