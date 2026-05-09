class SoundManager {
  constructor() {
    this.audioContext = null;
    this.enabled = false;
    this.volume = 0.3;
    this.variation = 0.5;
  }
  
  init() {
    if (!this.audioContext) {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }
  }
  
  playDrop(intensity = 1, pitchShift = 0) {
    if (!this.enabled || !this.audioContext) return;
    
    const ctx = this.audioContext;
    const now = ctx.currentTime;
    
    const baseFreq = 800 + pitchShift * (Math.random() - 0.5) * 600 * this.variation;
    const freq1 = baseFreq * (1 + Math.random() * 0.1);
    const freq2 = baseFreq * 0.5 * (1 + Math.random() * 0.1);
    
    const volume = this.volume * Math.min(1, intensity * 0.8);
    
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    const gain2 = ctx.createGain();
    const masterGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq1, now);
    osc2.frequency.setValueAtTime(freq2, now);
    
    osc1.frequency.exponentialRampToValueAtTime(freq1 * 0.8, now + 0.15);
    osc2.frequency.exponentialRampToValueAtTime(freq2 * 0.7, now + 0.2);
    
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2000, now);
    filter.frequency.exponentialRampToValueAtTime(500, now + 0.2);
    filter.Q.value = 2;
    
    gain1.gain.setValueAtTime(0, now);
    gain1.gain.linearRampToValueAtTime(0.4 * volume, now + 0.005);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    
    gain2.gain.setValueAtTime(0, now);
    gain2.gain.linearRampToValueAtTime(0.3 * volume, now + 0.01);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    
    masterGain.gain.setValueAtTime(1, now);
    
    osc1.connect(gain1);
    osc2.connect(gain2);
    gain1.connect(filter);
    gain2.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);
    
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.4);
    osc2.stop(now + 0.5);
  }
  
  playSplash() {
    if (!this.enabled || !this.audioContext) return;
    
    const ctx = this.audioContext;
    const now = ctx.currentTime;
    
    const noiseBuffer = this.createNoiseBuffer();
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    
    const noiseGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1500, now);
    filter.frequency.exponentialRampToValueAtTime(200, now + 0.3);
    
    noiseGain.gain.setValueAtTime(0, now);
    noiseGain.gain.linearRampToValueAtTime(0.2 * this.volume, now + 0.01);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    
    noiseSource.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    
    noiseSource.start(now);
    noiseSource.stop(now + 0.35);
  }
  
  createNoiseBuffer() {
    const ctx = this.audioContext;
    const bufferSize = ctx.sampleRate * 0.5;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    
    return buffer;
  }
}

class Recorder {
  constructor(canvas) {
    this.canvas = canvas;
    this.mediaRecorder = null;
    this.chunks = [];
    this.isRecording = false;
    this.startTime = 0;
    this.duration = 5;
    this.exportFormat = 'video';
    this.onUpdate = null;
    this.onComplete = null;
    this.timerInterval = null;
    this.gifFrames = [];
  }
  
  start(duration, format) {
    this.duration = duration;
    this.exportFormat = format;
    
    if (format === 'video') {
      this.startVideoRecording();
    } else {
      this.startGifRecording();
    }
  }
  
  startVideoRecording() {
    const stream = this.canvas.captureStream(30);
    const mimeTypes = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm'
    ];
    
    let mimeType = '';
    for (const type of mimeTypes) {
      if (MediaRecorder.isTypeSupported(type)) {
        mimeType = type;
        break;
      }
    }
    
    if (!mimeType) {
      alert('您的浏览器不支持视频录制，建议使用 Chrome 浏览器');
      return false;
    }
    
    this.chunks = [];
    this.mediaRecorder = new MediaRecorder(stream, {
      mimeType: mimeType,
      videoBitsPerSecond: 2500000
    });
    
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };
    
    this.mediaRecorder.onstop = () => {
      const blob = new Blob(this.chunks, { type: 'video/webm' });
      this.downloadBlob(blob, 'water-ripples.webm');
      this.isRecording = false;
      this.stopTimer();
      if (this.onComplete) this.onComplete();
    };
    
    this.mediaRecorder.start(100);
    this.isRecording = true;
    this.startTime = Date.now();
    this.startTimer();
    
    setTimeout(() => this.stop(), this.duration * 1000);
    return true;
  }
  
  startGifRecording() {
    this.gifFrames = [];
    this.isRecording = true;
    this.startTime = Date.now();
    this.startTimer();
    
    const captureFrame = () => {
      if (!this.isRecording) return;
      
      const tempCanvas = document.createElement('canvas');
      const maxSize = 480;
      const scale = Math.min(1, maxSize / this.canvas.width, maxSize / this.canvas.height);
      tempCanvas.width = Math.floor(this.canvas.width * scale);
      tempCanvas.height = Math.floor(this.canvas.height * scale);
      
      const tempCtx = tempCanvas.getContext('2d');
      tempCtx.drawImage(this.canvas, 0, 0, tempCanvas.width, tempCanvas.height);
      
      this.gifFrames.push(tempCanvas);
      
      if (this.gifFrames.length < this.duration * 10) {
        setTimeout(captureFrame, 100);
      } else {
        this.createGif();
      }
    };
    
    captureFrame();
  }
  
  createGif() {
    const canvas = document.createElement('canvas');
    canvas.width = this.gifFrames[0].width;
    canvas.height = this.gifFrames[0].height;
    const ctx = canvas.getContext('2d');
    
    const gifData = this.generateGif(ctx, canvas.width, canvas.height);
    const blob = new Blob([gifData], { type: 'image/gif' });
    this.downloadBlob(blob, 'water-ripples.gif');
    
    this.isRecording = false;
    this.stopTimer();
    if (this.onComplete) this.onComplete();
  }
  
  generateGif(ctx, width, height) {
    const frames = this.gifFrames;
    const delay = 10;
    
    const header = [
      0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
      (width & 0xff), (width >> 8) & 0xff,
      (height & 0xff), (height >> 8) & 0xff,
      0x77, 0x00, 0x00
    ];
    
    const palette = [];
    for (let i = 0; i < 256; i++) {
      palette.push(i, i, i);
    }
    
    const graphicControlExt = [
      0x21, 0xf9, 0x04, 0x09,
      (delay & 0xff), (delay >> 8) & 0xff,
      0x00, 0x00
    ];
    
    const imageDescriptor = [
      0x2c, 0x00, 0x00, 0x00, 0x00,
      (width & 0xff), (width >> 8) & 0xff,
      (height & 0xff), (height >> 8) & 0xff,
      0x00
    ];
    
    let result = [];
    result = result.concat(header);
    result = result.concat(palette);
    
    frames.forEach((frame, index) => {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(frame, 0, 0);
      
      const imageData = ctx.getImageData(0, 0, width, height);
      const pixels = [];
      
      for (let i = 0; i < imageData.data.length; i += 4) {
        const r = imageData.data[i];
        const g = imageData.data[i + 1];
        const b = imageData.data[i + 2];
        const gray = Math.floor(0.299 * r + 0.587 * g + 0.114 * b);
        pixels.push(gray);
      }
      
      result = result.concat(graphicControlExt);
      result = result.concat(imageDescriptor);
      
      const lzwData = this.lzwEncode(pixels, 8);
      result.push(lzwData.length + 1);
      result = result.concat([8]);
      
      let offset = 0;
      while (offset < lzwData.length) {
        const chunkSize = Math.min(255, lzwData.length - offset);
        result.push(chunkSize);
        for (let i = 0; i < chunkSize; i++) {
          result.push(lzwData[offset + i]);
        }
        offset += chunkSize;
      }
      
      result.push(0x00);
    });
    
    result.push(0x3b);
    
    return new Uint8Array(result);
  }
  
  lzwEncode(data, minCodeSize) {
    const result = [];
    let bitBuffer = 0;
    let bitCount = 0;
    
    const maxCode = 4095;
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    
    let dict = [];
    let nextCode = eoiCode + 1;
    let codeSize = minCodeSize + 1;
    
    for (let i = 0; i < clearCode; i++) {
      dict[String.fromCharCode(i)] = i;
    }
    
    const writeCode = (code, size) => {
      bitBuffer |= (code << bitCount);
      bitCount += size;
      
      while (bitCount >= 8) {
        result.push(bitBuffer & 0xff);
        bitBuffer >>= 8;
        bitCount -= 8;
      }
    };
    
    writeCode(clearCode, codeSize);
    
    let sequence = String.fromCharCode(data[0]);
    
    for (let i = 1; i < data.length; i++) {
      const next = sequence + String.fromCharCode(data[i]);
      
      if (dict[next] !== undefined) {
        sequence = next;
      } else {
        writeCode(dict[sequence], codeSize);
        
        if (nextCode <= maxCode) {
          dict[next] = nextCode++;
          
          if (nextCode > (1 << codeSize) && codeSize < 12) {
            codeSize++;
          }
        } else {
          writeCode(clearCode, codeSize);
          dict = [];
          nextCode = eoiCode + 1;
          codeSize = minCodeSize + 1;
          
          for (let j = 0; j < clearCode; j++) {
            dict[String.fromCharCode(j)] = j;
          }
        }
        
        sequence = String.fromCharCode(data[i]);
      }
    }
    
    writeCode(dict[sequence], codeSize);
    writeCode(eoiCode, codeSize);
    
    if (bitCount > 0) {
      result.push(bitBuffer & 0xff);
    }
    
    return result;
  }
  
  stop() {
    if (this.exportFormat === 'video' && this.mediaRecorder) {
      if (this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
    }
  }
  
  startTimer() {
    const recordingTimeEl = document.getElementById('recordingTime');
    this.timerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - this.startTime) / 1000);
      const mins = Math.floor(elapsed / 60);
      const secs = elapsed % 60;
      if (recordingTimeEl) {
        recordingTimeEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
      }
      if (this.onUpdate) this.onUpdate(elapsed);
    }, 250);
  }
  
  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }
  
  downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const downloadBtn = document.getElementById('downloadBtn');
    const downloadLink = document.getElementById('downloadLink');
    
    downloadBtn.onclick = () => {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };
    
    if (downloadLink) {
      downloadLink.classList.remove('hidden');
    }
  }
}

class WaterRippleSimulator {
  constructor() {
    this.canvas = document.getElementById('waterCanvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    
    this.width = 0;
    this.height = 0;
    this.gridWidth = 0;
    this.gridHeight = 0;
    
    this.current = null;
    this.previous = null;
    this.imageData = null;
    this.pixelData = null;
    
    this.reflectionCanvas = null;
    this.reflectionCtx = null;
    
    this.parameters = {
      decay: 0.995,
      intensity: 150,
      radius: 5,
      rainMode: false,
      rainFreq: 500,
      rainSizeVar: 0.5,
      reflectionMode: true,
      reflectionIntensity: 0.6,
      distortionIntensity: 1.0,
      sceneTheme: 'moonlight',
      soundMode: false,
      soundVolume: 0.3,
      soundVariation: 0.5
    };
    
    this.themes = {
      moonlight: {
        sky: ['#0a1628', '#1a2a4a', '#2d4a6a'],
        horizon: '#3a5a8a',
        water: [10, 25, 50],
        moon: { x: 0.7, y: 0.15, size: 0.08, color: '#fffacd' },
        mountains: [
          { x: 0.1, width: 0.3, height: 0.4, color: '#1a2a3a' },
          { x: 0.5, width: 0.4, height: 0.5, color: '#0f1a2a' },
          { x: 0.8, width: 0.3, height: 0.35, color: '#1a2a3a' }
        ],
        stars: 50
      },
      sunset: {
        sky: ['#1a0a28', '#4a1a3a', '#8a4a2a', '#da8a4a'],
        horizon: '#ffaa66',
        water: [30, 20, 40],
        sun: { x: 0.7, y: 0.3, size: 0.12, color: '#ffcc44' },
        mountains: [
          { x: 0.0, width: 0.5, height: 0.45, color: '#2a1a2a' },
          { x: 0.4, width: 0.5, height: 0.4, color: '#3a2a3a' }
        ],
        stars: 10
      },
      forest: {
        sky: ['#1a2a1a', '#2a4a2a', '#4a6a4a'],
        horizon: '#6a8a5a',
        water: [15, 35, 25],
        trees: [
          { x: 0.1, height: 0.5, width: 0.08 },
          { x: 0.2, height: 0.4, width: 0.06 },
          { x: 0.3, height: 0.6, width: 0.07 },
          { x: 0.45, height: 0.45, width: 0.06 },
          { x: 0.55, height: 0.55, width: 0.08 },
          { x: 0.65, height: 0.5, width: 0.05 },
          { x: 0.75, height: 0.45, width: 0.07 },
          { x: 0.85, height: 0.5, width: 0.06 },
          { x: 0.95, height: 0.4, width: 0.05 }
        ],
        stars: 5
      },
      ocean: {
        sky: ['#050510', '#0a0a20', '#151530'],
        horizon: '#202050',
        water: [5, 10, 25],
        stars: 100,
        nebula: true
      }
    };
    
    this.presets = [];
    this.rainIntervalId = null;
    this.isDragging = false;
    
    this.lastRippleTime = 0;
    this.rippleCooldown = 30;
    this.lastRainTime = 0;
    this.isPageVisible = true;
    
    this.soundManager = new SoundManager();
    this.recorder = new Recorder(this.canvas);
    
    this.init();
  }
  
  init() {
    this.setupCanvas();
    this.setupEventListeners();
    this.loadPresets();
    this.setupVisibilityListener();
    this.createReflectionCanvas();
    this.animate();
  }
  
  setupCanvas() {
    const resize = () => {
      const container = this.canvas.parentElement;
      const rect = container.getBoundingClientRect();
      
      this.width = rect.width;
      this.height = rect.height;
      
      this.canvas.width = this.width;
      this.canvas.height = this.height;
      
      this.gridWidth = Math.ceil(this.width / 2);
      this.gridHeight = Math.ceil(this.height / 2);
      
      const size = this.gridWidth * this.gridHeight;
      this.current = new Float32Array(size);
      this.previous = new Float32Array(size);
      
      this.imageData = this.ctx.createImageData(this.width, this.height);
      this.pixelData = this.imageData.data;
      
      this.createReflectionCanvas();
      this.render();
    };
    
    resize();
    window.addEventListener('resize', resize);
  }
  
  createReflectionCanvas() {
    this.reflectionCanvas = document.createElement('canvas');
    this.reflectionCanvas.width = this.width;
    this.reflectionCanvas.height = this.height;
    this.reflectionCtx = this.reflectionCanvas.getContext('2d');
    this.renderScene(this.reflectionCtx);
  }
  
  renderScene(ctx) {
    const theme = this.themes[this.parameters.sceneTheme] || this.themes.moonlight;
    const w = this.width;
    const h = this.height;
    
    const horizonY = h * 0.4;
    
    const skyGradient = ctx.createLinearGradient(0, 0, 0, horizonY);
    theme.sky.forEach((color, i) => {
      skyGradient.addColorStop(i / (theme.sky.length - 1), color);
    });
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, w, horizonY);
    
    if (theme.stars) {
      for (let i = 0; i < theme.stars; i++) {
        const x = (Math.sin(i * 13.37) * 0.5 + 0.5) * w;
        const y = (Math.cos(i * 7.33) * 0.5 + 0.5) * horizonY * 0.9;
        const size = 0.5 + Math.sin(i * 3.14) * 1;
        const alpha = 0.3 + Math.sin(i * 2.71) * 0.5;
        
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.fill();
      }
    }
    
    if (theme.nebula) {
      for (let i = 0; i < 3; i++) {
        const x = w * (0.2 + i * 0.3);
        const y = h * (0.1 + Math.sin(i) * 0.05);
        const radius = Math.min(w, h) * (0.15 + i * 0.05);
        
        const nebulaGradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
        const colors = [
          ['#4a1a6a', 'transparent'],
          ['#1a4a6a', 'transparent'],
          ['#6a1a4a', 'transparent']
        ];
        nebulaGradient.addColorStop(0, colors[i][0]);
        nebulaGradient.addColorStop(1, colors[i][1]);
        
        ctx.fillStyle = nebulaGradient;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
    }
    
    if (theme.moon || theme.sun) {
      const celestial = theme.moon || theme.sun;
      const cx = w * celestial.x;
      const cy = h * celestial.y;
      const radius = Math.min(w, h) * celestial.size;
      
      const glowGradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 3);
      glowGradient.addColorStop(0, celestial.color);
      glowGradient.addColorStop(0.3, celestial.color + '44');
      glowGradient.addColorStop(1, 'transparent');
      ctx.fillStyle = glowGradient;
      ctx.fillRect(0, 0, w, horizonY);
      
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = celestial.color;
      ctx.fill();
    }
    
    if (theme.mountains) {
      theme.mountains.forEach(mountain => {
        ctx.beginPath();
        ctx.moveTo(w * mountain.x, horizonY);
        ctx.lineTo(w * mountain.x + w * mountain.width * 0.3, horizonY - h * mountain.height);
        ctx.lineTo(w * mountain.x + w * mountain.width * 0.5, horizonY - h * mountain.height * 0.7);
        ctx.lineTo(w * mountain.x + w * mountain.width, horizonY);
        ctx.closePath();
        ctx.fillStyle = mountain.color;
        ctx.fill();
      });
    }
    
    if (theme.trees) {
      theme.trees.forEach(tree => {
        const baseY = horizonY;
        const treeHeight = h * tree.height;
        const treeWidth = w * tree.width;
        
        ctx.fillStyle = '#1a2a1a';
        ctx.fillRect(w * tree.x - 2, baseY - treeHeight * 0.6, 4, treeHeight * 0.6);
        
        ctx.beginPath();
        ctx.moveTo(w * tree.x, baseY - treeHeight);
        ctx.lineTo(w * tree.x - treeWidth / 2, baseY - treeHeight * 0.3);
        ctx.lineTo(w * tree.x + treeWidth / 2, baseY - treeHeight * 0.3);
        ctx.closePath();
        ctx.fillStyle = '#2a4a2a';
        ctx.fill();
        
        ctx.beginPath();
        ctx.moveTo(w * tree.x, baseY - treeHeight * 0.7);
        ctx.lineTo(w * tree.x - treeWidth * 0.4, baseY - treeHeight * 0.15);
        ctx.lineTo(w * tree.x + treeWidth * 0.4, baseY - treeHeight * 0.15);
        ctx.closePath();
        ctx.fillStyle = '#3a5a3a';
        ctx.fill();
      });
    }
    
    const waterGradient = ctx.createLinearGradient(0, horizonY, 0, h);
    waterGradient.addColorStop(0, theme.horizon || '#2a3a5a');
    waterGradient.addColorStop(1, `rgb(${theme.water[0]}, ${theme.water[1]}, ${theme.water[2]})`);
    ctx.fillStyle = waterGradient;
    ctx.fillRect(0, horizonY, w, h - horizonY);
    
    ctx.save();
    ctx.translate(0, horizonY * 2);
    ctx.scale(1, -1);
    
    ctx.globalAlpha = 0.3;
    const reflectionGradient = ctx.createLinearGradient(0, 0, 0, horizonY);
    theme.sky.forEach((color, i) => {
      reflectionGradient.addColorStop(i / (theme.sky.length - 1), color);
    });
    ctx.fillStyle = reflectionGradient;
    ctx.fillRect(0, 0, w, horizonY);
    
    if (theme.moon || theme.sun) {
      const celestial = theme.moon || theme.sun;
      const cx = w * celestial.x;
      const cy = h * celestial.y;
      const radius = Math.min(w, h) * celestial.size;
      
      ctx.globalAlpha = 0.2;
      ctx.beginPath();
      ctx.ellipse(cx, -cy + horizonY * 2, radius * 1.5, radius * 0.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = celestial.color;
      ctx.fill();
    }
    
    ctx.restore();
  }
  
  setupVisibilityListener() {
    document.addEventListener('visibilitychange', () => {
      this.isPageVisible = !document.hidden;
      
      if (this.isPageVisible) {
        this.lastRainTime = performance.now();
      }
    });
  }
  
  setupEventListeners() {
    const handleInteraction = (e) => {
      e.preventDefault();
      
      const now = performance.now();
      if (now - this.lastRippleTime < this.rippleCooldown) {
        return;
      }
      this.lastRippleTime = now;
      
      const rect = this.canvas.getBoundingClientRect();
      let x, y;
      
      if (e.touches) {
        x = (e.touches[0].clientX - rect.left) / this.width * this.gridWidth;
        y = (e.touches[0].clientY - rect.top) / this.height * this.gridHeight;
      } else {
        x = (e.clientX - rect.left) / this.width * this.gridWidth;
        y = (e.clientY - rect.top) / this.height * this.gridHeight;
      }
      
      this.createRipple(Math.floor(x), Math.floor(y));
      this.soundManager.playDrop(1, 0);
    };
    
    this.canvas.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      handleInteraction(e);
    });
    
    this.canvas.addEventListener('mousemove', (e) => {
      if (this.isDragging) {
        handleInteraction(e);
      }
    });
    
    this.canvas.addEventListener('mouseup', () => {
      this.isDragging = false;
    });
    
    this.canvas.addEventListener('mouseleave', () => {
      this.isDragging = false;
    });
    
    this.canvas.addEventListener('touchstart', (e) => {
      this.isDragging = true;
      handleInteraction(e);
    }, { passive: false });
    
    this.canvas.addEventListener('touchmove', (e) => {
      if (this.isDragging) {
        handleInteraction(e);
      }
    }, { passive: false });
    
    this.canvas.addEventListener('touchend', () => {
      this.isDragging = false;
    });
    
    this.setupControlListeners();
  }
  
  setupControlListeners() {
    const controls = [
      { id: 'decay', param: 'decay', valueId: 'decayValue' },
      { id: 'intensity', param: 'intensity', valueId: 'intensityValue' },
      { id: 'radius', param: 'radius', valueId: 'radiusValue' },
      { id: 'rainFreq', param: 'rainFreq', valueId: 'rainFreqValue' },
      { id: 'rainSizeVar', param: 'rainSizeVar', valueId: 'rainSizeVarValue' },
      { id: 'reflectionIntensity', param: 'reflectionIntensity', valueId: 'reflectionIntensityValue' },
      { id: 'distortionIntensity', param: 'distortionIntensity', valueId: 'distortionIntensityValue' },
      { id: 'soundVolume', param: 'soundVolume', valueId: 'soundVolumeValue' },
      { id: 'soundVariation', param: 'soundVariation', valueId: 'soundVariationValue' },
      { id: 'recordDuration', param: 'recordDuration', valueId: 'recordDurationValue' }
    ];
    
    controls.forEach(ctrl => {
      const input = document.getElementById(ctrl.id);
      const valueEl = document.getElementById(ctrl.valueId);
      
      if (input && valueEl) {
        input.addEventListener('input', () => {
          const value = parseFloat(input.value);
          this.parameters[ctrl.param] = value;
          valueEl.textContent = value;
          
          if (ctrl.param === 'soundVolume') {
            this.soundManager.volume = value;
          }
          if (ctrl.param === 'soundVariation') {
            this.soundManager.variation = value;
          }
        });
      }
    });
    
    const rainMode = document.getElementById('rainMode');
    const rainFreq = document.getElementById('rainFreq');
    const rainSizeVar = document.getElementById('rainSizeVar');
    
    if (rainMode) {
      rainMode.addEventListener('change', () => {
        this.parameters.rainMode = rainMode.checked;
        if (rainFreq) rainFreq.disabled = !rainMode.checked;
        if (rainSizeVar) rainSizeVar.disabled = !rainMode.checked;
        this.toggleRainMode();
      });
    }
    
    const reflectionMode = document.getElementById('reflectionMode');
    const sceneTheme = document.getElementById('sceneTheme');
    
    if (reflectionMode) {
      reflectionMode.addEventListener('change', () => {
        this.parameters.reflectionMode = reflectionMode.checked;
      });
    }
    
    if (sceneTheme) {
      sceneTheme.addEventListener('change', () => {
        this.parameters.sceneTheme = sceneTheme.value;
        this.createReflectionCanvas();
      });
    }
    
    const soundMode = document.getElementById('soundMode');
    if (soundMode) {
      soundMode.addEventListener('change', () => {
        this.parameters.soundMode = soundMode.checked;
        this.soundManager.enabled = soundMode.checked;
        if (soundMode.checked) {
          this.soundManager.init();
        }
      });
    }
    
    const recordBtn = document.getElementById('recordBtn');
    if (recordBtn) {
      recordBtn.addEventListener('click', () => this.toggleRecording());
    }
    
    document.getElementById('savePresetBtn').addEventListener('click', () => {
      this.saveCurrentPreset();
    });
    
    document.getElementById('loadPresetBtn').addEventListener('click', () => {
      this.loadSelectedPreset();
    });
    
    document.getElementById('deletePresetBtn').addEventListener('click', () => {
      this.deleteSelectedPreset();
    });
    
    document.getElementById('clearBtn').addEventListener('click', () => {
      this.clearRipples();
    });
  }
  
  toggleRecording() {
    const recordBtn = document.getElementById('recordBtn');
    const recordingStatus = document.getElementById('recordingStatus');
    const downloadLink = document.getElementById('downloadLink');
    
    if (this.recorder.isRecording) {
      this.recorder.stop();
      recordBtn.textContent = '开始录制';
      recordBtn.classList.remove('recording');
      recordingStatus.classList.add('hidden');
    } else {
      const duration = parseInt(document.getElementById('recordDuration').value);
      const format = document.getElementById('exportFormat').value;
      
      this.soundManager.init();
      
      if (downloadLink) {
        downloadLink.classList.add('hidden');
      }
      
      if (this.recorder.start(duration, format)) {
        recordBtn.textContent = '停止录制';
        recordBtn.classList.add('recording');
        recordingStatus.classList.remove('hidden');
        
        this.recorder.onComplete = () => {
          recordBtn.textContent = '开始录制';
          recordBtn.classList.remove('recording');
          recordingStatus.classList.add('hidden');
        };
      }
    }
  }
  
  createRipple(centerX, centerY, customRadius = null, customIntensity = null) {
    const gw = this.gridWidth;
    const gh = this.gridHeight;
    const radius = customRadius !== null ? customRadius : this.parameters.radius;
    const intensity = customIntensity !== null ? customIntensity : this.parameters.intensity;
    
    const xMin = Math.max(0, centerX - radius);
    const xMax = Math.min(gw - 1, centerX + radius);
    const yMin = Math.max(0, centerY - radius);
    const yMax = Math.min(gh - 1, centerY + radius);
    
    const radiusSq = radius * radius;
    const maxHeight = 500;
    
    for (let y = yMin; y <= yMax; y++) {
      for (let x = xMin; x <= xMax; x++) {
        const dx = x - centerX;
        const dy = y - centerY;
        const distSq = dx * dx + dy * dy;
        
        if (distSq <= radiusSq) {
          const dist = Math.sqrt(distSq);
          const factor = 1 - dist / radius;
          const smoothFactor = factor * factor * (3 - 2 * factor);
          const idx = y * gw + x;
          const newValue = this.current[idx] + intensity * smoothFactor;
          this.current[idx] = Math.max(-maxHeight, Math.min(maxHeight, newValue));
        }
      }
    }
  }
  
  updatePhysics() {
    const gw = this.gridWidth;
    const gh = this.gridHeight;
    const decay = this.parameters.decay;
    
    const temp = this.previous;
    this.previous = this.current;
    this.current = temp;
    
    for (let y = 1; y < gh - 1; y++) {
      const rowOffset = y * gw;
      const prevRow = rowOffset - gw;
      const nextRow = rowOffset + gw;
      
      for (let x = 1; x < gw - 1; x++) {
        const idx = rowOffset + x;
        
        const neighbors = 
          this.previous[idx - 1] + 
          this.previous[idx + 1] + 
          this.previous[prevRow + x] + 
          this.previous[nextRow + x];
        
        this.current[idx] = (neighbors * 0.5 - this.current[idx]) * decay;
      }
    }
  }
  
  render() {
    const gw = this.gridWidth;
    const gh = this.gridHeight;
    const data = this.pixelData;
    
    const theme = this.themes[this.parameters.sceneTheme] || this.themes.moonlight;
    const waterBaseR = theme.water[0];
    const waterBaseG = theme.water[1];
    const waterBaseB = theme.water[2];
    
    const scaleX = gw / this.width;
    const scaleY = gh / this.height;
    
    let sceneData = null;
    if (this.parameters.reflectionMode) {
      this.reflectionCtx.drawImage(this.reflectionCanvas, 0, 0);
      sceneData = this.reflectionCtx.getImageData(0, 0, this.width, this.height).data;
    }
    
    for (let y = 0; y < this.height; y++) {
      const gy = Math.floor(y * scaleY);
      const rowOffset = gy * gw;
      
      for (let x = 0; x < this.width; x++) {
        const gx = Math.floor(x * scaleX);
        const idx = rowOffset + gx;
        const pixelIdx = (y * this.width + x) * 4;
        
        const height = this.current[idx];
        const clampedHeight = Math.max(-500, Math.min(500, height));
        
        let dx = 0;
        let dy = 0;
        
        if (gx > 0 && gx < gw - 1) {
          dx = this.current[idx - 1] - this.current[idx + 1];
        }
        if (gy > 0 && gy < gh - 1) {
          dy = this.current[idx - gw] - this.current[idx + gw];
        }
        
        let r = waterBaseR;
        let g = waterBaseG;
        let b = waterBaseB;
        
        if (this.parameters.reflectionMode && sceneData) {
          const distortX = dx * 0.02 * this.parameters.distortionIntensity;
          const distortY = dy * 0.02 * this.parameters.distortionIntensity;
          
          const horizonY = this.height * 0.4;
          const reflectionY = horizonY + (horizonY - y) * 1.2 + distortY * 30;
          
          let refX = x + distortX * 20;
          let refY = Math.max(horizonY, Math.min(this.height - 1, reflectionY));
          
          refX = Math.max(0, Math.min(this.width - 1, refX));
          
          const refIdx = (Math.floor(refY) * this.width + Math.floor(refX)) * 4;
          
          const reflectionAlpha = this.parameters.reflectionIntensity * Math.max(0, 1 - (y - horizonY) / (this.height - horizonY));
          const waveModulation = Math.sin(clampedHeight * 0.05) * 0.3 + 0.7;
          
          r += (sceneData[refIdx] - r) * reflectionAlpha * waveModulation;
          g += (sceneData[refIdx + 1] - g) * reflectionAlpha * waveModulation;
          b += (sceneData[refIdx + 2] - b) * reflectionAlpha * waveModulation;
        }
        
        const lighting = Math.min(120, Math.abs(dx) + Math.abs(dy)) / 120;
        const highlight = Math.max(0, clampedHeight) / 300;
        const shadow = Math.max(0, -clampedHeight) / 300;
        
        r = Math.min(255, r + lighting * 40 + highlight * 80);
        g = Math.min(255, g + lighting * 60 + highlight * 120);
        b = Math.min(255, b + lighting * 80 + highlight * 150);
        
        r = Math.max(0, r - shadow * 30);
        g = Math.max(0, g - shadow * 50);
        b = Math.max(0, b - shadow * 70);
        
        const interference = Math.sin(clampedHeight * 0.1) * 0.2 + 0.8;
        r *= interference;
        g *= interference;
        b *= interference;
        
        data[pixelIdx] = Math.max(0, Math.min(255, Math.floor(r)));
        data[pixelIdx + 1] = Math.max(0, Math.min(255, Math.floor(g)));
        data[pixelIdx + 2] = Math.max(0, Math.min(255, Math.floor(b)));
        data[pixelIdx + 3] = 255;
      }
    }
    
    this.ctx.putImageData(this.imageData, 0, 0);
  }
  
  animate() {
    const now = performance.now();
    
    if (this.parameters.rainMode && this.isPageVisible) {
      const timeSinceLastRain = now - this.lastRainTime;
      
      if (timeSinceLastRain >= this.parameters.rainFreq) {
        const numDrops = Math.min(5, Math.floor(timeSinceLastRain / this.parameters.rainFreq));
        
        for (let i = 0; i < numDrops; i++) {
          this.dropSingleRain();
        }
        
        this.lastRainTime = now;
      }
    }
    
    this.updatePhysics();
    this.render();
    
    requestAnimationFrame(() => this.animate());
  }
  
  toggleRainMode() {
    if (this.parameters.rainMode) {
      this.lastRainTime = performance.now();
    }
  }
  
  startRain() {
    this.lastRainTime = performance.now();
  }
  
  stopRain() {
  }
  
  dropSingleRain() {
    const x = Math.random() * this.gridWidth;
    const y = Math.random() * this.gridHeight;
    
    const baseRadius = this.parameters.radius;
    const variation = this.parameters.rainSizeVar;
    const randomRadius = Math.max(2, Math.floor(baseRadius * (1 + (Math.random() - 0.5) * 2 * variation)));
    const randomIntensity = this.parameters.intensity * (0.5 + Math.random() * 1);
    
    this.createRipple(Math.floor(x), Math.floor(y), randomRadius, randomIntensity);
    this.soundManager.playDrop(randomRadius / baseRadius, 1);
  }
  
  clearRipples() {
    this.current.fill(0);
    this.previous.fill(0);
  }
  
  async loadPresets() {
    try {
      const response = await fetch('/api/presets');
      const result = await response.json();
      
      if (result.success) {
        this.presets = result.presets;
        this.updatePresetsList();
      }
    } catch (err) {
      console.error('加载预设失败:', err);
      this.presets = [];
      this.updatePresetsList();
    }
  }
  
  updatePresetsList() {
    const select = document.getElementById('presetsSelect');
    if (!select) return;
    
    select.innerHTML = '';
    
    if (this.presets.length === 0) {
      const option = document.createElement('option');
      option.textContent = '暂无预设';
      option.disabled = true;
      select.appendChild(option);
      return;
    }
    
    this.presets.forEach((preset, index) => {
      const option = document.createElement('option');
      option.value = index;
      option.textContent = preset.name;
      select.appendChild(option);
    });
  }
  
  async saveCurrentPreset() {
    const nameInput = document.getElementById('presetName');
    const name = nameInput.value.trim();
    
    if (!name) {
      alert('请输入预设名称');
      return;
    }
    
    try {
      const response = await fetch('/api/presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          parameters: { ...this.parameters }
        })
      });
      
      const result = await response.json();
      
      if (result.success) {
        nameInput.value = '';
        await this.loadPresets();
        alert('预设保存成功!');
      } else {
        alert('保存失败: ' + result.message);
      }
    } catch (err) {
      console.error('保存预设失败:', err);
      alert('保存失败，请检查网络连接');
    }
  }
  
  loadSelectedPreset() {
    const select = document.getElementById('presetsSelect');
    const index = parseInt(select.value);
    
    if (isNaN(index) || index < 0 || index >= this.presets.length) {
      alert('请选择一个预设');
      return;
    }
    
    const preset = this.presets[index];
    this.applyParameters(preset.parameters);
    alert('已加载预设: ' + preset.name);
  }
  
  async deleteSelectedPreset() {
    const select = document.getElementById('presetsSelect');
    const index = parseInt(select.value);
    
    if (isNaN(index) || index < 0 || index >= this.presets.length) {
      alert('请选择一个预设');
      return;
    }
    
    const preset = this.presets[index];
    
    if (!confirm('确定要删除预设 "' + preset.name + '" 吗?')) {
      return;
    }
    
    try {
      const response = await fetch('/api/presets/' + preset.id, {
        method: 'DELETE'
      });
      
      const result = await response.json();
      
      if (result.success) {
        await this.loadPresets();
        alert('预设已删除');
      } else {
        alert('删除失败: ' + result.message);
      }
    } catch (err) {
      console.error('删除预设失败:', err);
      alert('删除失败，请检查网络连接');
    }
  }
  
  applyParameters(params) {
    this.parameters = { ...this.parameters, ...params };
    
    const updateControl = (id, param, valueId) => {
      const input = document.getElementById(id);
      const valueEl = document.getElementById(valueId);
      if (input) input.value = this.parameters[param];
      if (valueEl) valueEl.textContent = this.parameters[param];
    };
    
    updateControl('decay', 'decay', 'decayValue');
    updateControl('intensity', 'intensity', 'intensityValue');
    updateControl('radius', 'radius', 'radiusValue');
    updateControl('rainFreq', 'rainFreq', 'rainFreqValue');
    updateControl('rainSizeVar', 'rainSizeVar', 'rainSizeVarValue');
    updateControl('reflectionIntensity', 'reflectionIntensity', 'reflectionIntensityValue');
    updateControl('distortionIntensity', 'distortionIntensity', 'distortionIntensityValue');
    updateControl('soundVolume', 'soundVolume', 'soundVolumeValue');
    updateControl('soundVariation', 'soundVariation', 'soundVariationValue');
    
    const rainMode = document.getElementById('rainMode');
    if (rainMode) {
      rainMode.checked = this.parameters.rainMode;
      const rainFreq = document.getElementById('rainFreq');
      const rainSizeVar = document.getElementById('rainSizeVar');
      if (rainFreq) rainFreq.disabled = !this.parameters.rainMode;
      if (rainSizeVar) rainSizeVar.disabled = !this.parameters.rainMode;
    }
    
    const reflectionMode = document.getElementById('reflectionMode');
    if (reflectionMode) {
      reflectionMode.checked = this.parameters.reflectionMode;
    }
    
    const sceneTheme = document.getElementById('sceneTheme');
    if (sceneTheme) {
      sceneTheme.value = this.parameters.sceneTheme;
      this.createReflectionCanvas();
    }
    
    const soundMode = document.getElementById('soundMode');
    if (soundMode) {
      soundMode.checked = this.parameters.soundMode;
      this.soundManager.enabled = this.parameters.soundMode;
      this.soundManager.volume = this.parameters.soundVolume;
      this.soundManager.variation = this.parameters.soundVariation;
    }
    
    this.toggleRainMode();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new WaterRippleSimulator();
});
