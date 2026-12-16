import './style.css';
import { level1 } from './data/levels.ts';
import {
  clamp,
  createMasks,
  dist,
  mirrorEnds,
  pointInRect,
  scoreDeveloped,
  traceBeam
} from './game/geometry.ts';
import type { BeamTrace } from './game/geometry.ts';
import type { LevelData, LightProp, MirrorProp, Vec } from './game/types.ts';

type Screen = 'title' | 'how' | 'credits' | 'story' | 'play' | 'results';
type DragMode = 'move-light' | 'rotate-light' | 'move-mirror' | 'rotate-mirror' | null;

interface Button {
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  action: () => void;
  accent?: boolean;
}

interface Snapshot {
  light: LightProp;
  mirror: MirrorProp;
  developed: Uint8Array;
  bearX: number;
}

const WORLD_W = 1600;
const WORLD_H = 900;
const canvasElement = document.querySelector<HTMLCanvasElement>('#game');
if (!canvasElement) throw new Error('Missing game canvas');
const canvas: HTMLCanvasElement = canvasElement;
const context2d = canvas.getContext('2d');
if (!context2d) throw new Error('Canvas 2D is unavailable');
const ctx: CanvasRenderingContext2D = context2d;

class AfterglowGame {
  private level: LevelData = level1;
  private masks = createMasks(level1);
  private light: LightProp = structuredClone(level1.lightStart);
  private mirror: MirrorProp = structuredClone(level1.mirrorStart);
  private developed = new Uint8Array(level1.grid.cols * level1.grid.rows);
  private muralCanvas = document.createElement('canvas');
  private muralCtx: CanvasRenderingContext2D;
  private screen: Screen = 'title';
  private paused = false;
  private buttons: Button[] = [];
  private scaleX = 1;
  private scaleY = 1;
  private selected: 'light' | 'mirror' | null = null;
  private dragMode: DragMode = null;
  private dragOffset: Vec = { x: 0, y: 0 };
  private dragRotationOffset = 0;
  private undoStack: Snapshot[] = [];
  private keys = new Set<string>();
  private bearX = 300;
  private bearDir = 1;
  private beamOn = false;
  private beamTrace: BeamTrace = { paths: [], cells: new Set() };
  private beamDirty = true;
  private toast = '';
  private toastUntil = 0;
  private lastTime = performance.now();
  private fps = 60;
  private finalMatch = 0;
  private startTimestamp = performance.now();

  constructor() {
    const muralContext = this.muralCanvas.getContext('2d');
    if (!muralContext) throw new Error('Mural canvas unavailable');
    this.muralCtx = muralContext;
    this.muralCanvas.width = this.level.wall.w;
    this.muralCanvas.height = this.level.wall.h;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', (event) => this.pointerDown(event));
    canvas.addEventListener('pointermove', (event) => this.pointerMove(event));
    canvas.addEventListener('pointerup', () => this.pointerUp());
    canvas.addEventListener('pointercancel', () => this.pointerUp());
    window.addEventListener('keydown', (event) => this.keyDown(event));
    window.addEventListener('keyup', (event) => this.keys.delete(event.key.toLowerCase()));
    requestAnimationFrame((time) => this.loop(time));
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    this.scaleX = canvas.width / WORLD_W;
    this.scaleY = canvas.height / WORLD_H;
  }

  private toWorld(event: PointerEvent): Vec {
    const rect = canvas.getBoundingClientRect();
    const dprX = canvas.width / rect.width;
    const dprY = canvas.height / rect.height;
    return {
      x: ((event.clientX - rect.left) * dprX) / this.scaleX,
      y: ((event.clientY - rect.top) * dprY) / this.scaleY
    };
  }

  private loop(time: number): void {
    const dt = Math.min(0.05, (time - this.lastTime) / 1000);
    this.lastTime = time;
    if (dt > 0) this.fps = this.fps * 0.94 + (1 / dt) * 0.06;
    this.update(dt, time);
    this.render(time);
    requestAnimationFrame((next) => this.loop(next));
  }

  private update(dt: number, time: number): void {
    if (this.screen !== 'play' || this.paused) return;
    const left = this.keys.has('arrowleft') || this.keys.has('a');
    const right = this.keys.has('arrowright') || this.keys.has('d');
    if (left !== right) {
      this.bearDir = right ? 1 : -1;
      this.bearX = clamp(this.bearX + this.bearDir * 260 * dt, 170, 1430);
    }

    if (this.beamDirty) {
      this.beamTrace = traceBeam(this.level, this.masks, this.light, this.mirror);
      this.beamDirty = false;
    }
    if (time > this.toastUntil) this.toast = '';
    if (!this.beamOn) return;

    let changed = false;
    for (const cell of this.beamTrace.cells) {
      if (!this.masks.hidden[cell] || this.developed[cell]) continue;
      this.developed[cell] = 1;
      this.paintCell(cell);
      changed = true;
    }
    if (changed) {
      const score = this.score();
      if (score.match >= this.level.winThreshold) {
        this.finalMatch = score.match;
        this.beamOn = false;
        this.screen = 'results';
      }
    }
  }

  private keyDown(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) event.preventDefault();
    this.keys.add(key);

    if (this.screen === 'title' && key === 'enter' && !event.repeat) {
      this.screen = 'story';
      return;
    }
    if (this.screen === 'story' && (key === 'enter' || key === ' ') && !event.repeat) {
      this.startLevel();
      return;
    }
    if (this.screen !== 'play') return;

    if (key === 'escape') {
      if (!event.repeat) this.paused = !this.paused;
      return;
    }
    if (this.paused) return;
    if (event.repeat && key !== 'r') return;
    if (key === ' ') this.toggleBeam();
    if (key === 'z') this.undo();
    if (key === 'm') {
      this.selected = 'mirror';
      this.showToast('Mirror selected — drag it or rotate with R');
    }
    if (key === 'c') this.showToast('Colour gels arrive in Level 2');
    if (key === 'r') this.rotateSelected(event.shiftKey ? -1 : 1, !event.repeat);
  }

  private pointerDown(event: PointerEvent): void {
    const p = this.toWorld(event);
    for (const button of this.buttons) {
      if (pointInRect(p, button)) {
        button.action();
        return;
      }
    }
    if (this.screen !== 'play' || this.paused) return;

    const lightHandle = this.lightHandle();
    const mirrorHandle = this.mirrorHandle();
    if (dist(p, lightHandle) < 25) {
      this.saveSnapshot();
      this.selected = 'light';
      this.dragMode = 'rotate-light';
      this.dragRotationOffset = this.light.angle - Math.atan2(p.y - this.light.pos.y, p.x - this.light.pos.x);
    } else if (dist(p, mirrorHandle) < 25) {
      this.saveSnapshot();
      this.selected = 'mirror';
      this.dragMode = 'rotate-mirror';
      this.dragRotationOffset = this.mirror.angle - Math.atan2(p.y - this.mirror.pos.y, p.x - this.mirror.pos.x);
    } else if (dist(p, this.light.pos) < 42) {
      this.saveSnapshot();
      this.selected = 'light';
      this.dragMode = 'move-light';
      this.dragOffset = { x: p.x - this.light.pos.x, y: p.y - this.light.pos.y };
    } else if (dist(p, this.mirror.pos) < 48 || this.nearMirror(p)) {
      this.saveSnapshot();
      this.selected = 'mirror';
      this.dragMode = 'move-mirror';
      this.dragOffset = { x: p.x - this.mirror.pos.x, y: p.y - this.mirror.pos.y };
    } else {
      this.selected = null;
    }
    canvas.setPointerCapture(event.pointerId);
  }

  private pointerMove(event: PointerEvent): void {
    if (!this.dragMode || this.screen !== 'play' || this.paused) return;
    const p = this.toWorld(event);
    if (this.dragMode === 'move-light') {
      this.light.pos.x = clamp(p.x - this.dragOffset.x, this.level.lightBounds.x, this.level.lightBounds.x + this.level.lightBounds.w);
      this.light.pos.y = clamp(p.y - this.dragOffset.y, this.level.lightBounds.y, this.level.lightBounds.y + this.level.lightBounds.h);
    } else if (this.dragMode === 'move-mirror') {
      this.mirror.pos.x = clamp(p.x - this.dragOffset.x, this.level.mirrorBounds.x, this.level.mirrorBounds.x + this.level.mirrorBounds.w);
      this.mirror.pos.y = clamp(p.y - this.dragOffset.y, this.level.mirrorBounds.y, this.level.mirrorBounds.y + this.level.mirrorBounds.h);
    } else if (this.dragMode === 'rotate-light') {
      this.light.angle = Math.atan2(p.y - this.light.pos.y, p.x - this.light.pos.x) + this.dragRotationOffset;
    } else if (this.dragMode === 'rotate-mirror') {
      this.mirror.angle = Math.atan2(p.y - this.mirror.pos.y, p.x - this.mirror.pos.x) + this.dragRotationOffset;
    }
    this.beamDirty = true;
  }

  private pointerUp(): void {
    this.dragMode = null;
  }

  private startLevel(): void {
    this.resetLevel();
    this.screen = 'play';
    this.startTimestamp = performance.now();
  }

  private resetLevel(): void {
    this.light = structuredClone(this.level.lightStart);
    this.mirror = structuredClone(this.level.mirrorStart);
    this.developed = new Uint8Array(this.level.grid.cols * this.level.grid.rows);
    this.undoStack = [];
    this.bearX = 300;
    this.beamOn = false;
    this.paused = false;
    this.finalMatch = 0;
    this.toast = '';
    this.toastUntil = 0;
    this.selected = null;
    this.beamDirty = true;
    this.muralCtx.clearRect(0, 0, this.muralCanvas.width, this.muralCanvas.height);
  }

  private toggleBeam(): void {
    if (!this.beamOn) this.saveSnapshot();
    this.beamOn = !this.beamOn;
    this.showToast(this.beamOn ? 'Light developing paint' : 'Light paused — aim the next beam');
  }

  private rotateSelected(direction: number, saveUndo = true): void {
    if (!this.selected) {
      this.showToast('Select the light or mirror first');
      return;
    }
    if (saveUndo) this.saveSnapshot();
    const amount = direction * (Math.PI / 24);
    if (this.selected === 'light') this.light.angle += amount;
    else this.mirror.angle += amount;
    this.beamDirty = true;
  }

  private saveSnapshot(): void {
    this.undoStack.push({
      light: structuredClone(this.light),
      mirror: structuredClone(this.mirror),
      developed: new Uint8Array(this.developed),
      bearX: this.bearX
    });
    if (this.undoStack.length > 60) this.undoStack.shift();
  }

  private undo(): void {
    const snapshot = this.undoStack.pop();
    if (!snapshot) {
      this.showToast('Nothing to undo');
      return;
    }
    this.light = snapshot.light;
    this.mirror = snapshot.mirror;
    this.developed = new Uint8Array(snapshot.developed);
    this.bearX = snapshot.bearX;
    this.beamOn = false;
    this.beamDirty = true;
    this.repaintMural();
    this.showToast('Undone');
  }

  private score() {
    return scoreDeveloped(this.developed, this.masks);
  }

  private paintCell(cell: number): void {
    const col = cell % this.level.grid.cols;
    const row = Math.floor(cell / this.level.grid.cols);
    this.muralCtx.fillStyle = this.masks.target[cell] ? '#f8c530' : '#8f681d';
    this.muralCtx.fillRect(col * this.masks.cellW, row * this.masks.cellH, this.masks.cellW + 0.35, this.masks.cellH + 0.35);
  }

  private repaintMural(): void {
    this.muralCtx.clearRect(0, 0, this.muralCanvas.width, this.muralCanvas.height);
    for (let i = 0; i < this.developed.length; i++) {
      if (this.developed[i]) this.paintCell(i);
    }
  }

  private showToast(text: string): void {
    this.toast = text;
    this.toastUntil = performance.now() + 2200;
  }

  private nearMirror(p: Vec): boolean {
    const [a, b] = mirrorEnds(this.mirror);
    const lengthSq = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = clamp(((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / lengthSq, 0, 1);
    return dist(p, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }) < 22;
  }

  private lightHandle(): Vec {
    return {
      x: clamp(this.light.pos.x + Math.cos(this.light.angle) * 74, 24, WORLD_W - 24),
      y: clamp(this.light.pos.y + Math.sin(this.light.angle) * 74, 24, WORLD_H - 24)
    };
  }

  private mirrorHandle(): Vec {
    return {
      x: clamp(this.mirror.pos.x + Math.cos(this.mirror.angle) * (this.mirror.length / 2 + 28), 24, WORLD_W - 24),
      y: clamp(this.mirror.pos.y + Math.sin(this.mirror.angle) * (this.mirror.length / 2 + 28), 24, WORLD_H - 24)
    };
  }

  private render(time: number): void {
    ctx.setTransform(this.scaleX, 0, 0, this.scaleY, 0, 0);
    this.buttons = [];

    if (this.screen === 'title') this.drawTitle(time);
    else if (this.screen === 'how') this.drawHow();
    else if (this.screen === 'credits') this.drawCredits();
    else if (this.screen === 'story') this.drawStory();
    else if (this.screen === 'play') this.drawPlay(time);
    else this.drawResults();
  }

  private drawTitle(time: number): void {
    this.drawCityBackdrop();
    this.drawBear(790, 575, 1.45, time);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f7ca45';
    ctx.font = '900 82px system-ui, sans-serif';
    ctx.fillText('DISCOBEAR', WORLD_W / 2, 185);
    ctx.fillStyle = '#c8d8ff';
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.fillText('AFTERGLOW', WORLD_W / 2, 242);
    ctx.fillStyle = '#aeb9cf';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('A light-reactive street-art puzzle', WORLD_W / 2, 292);
    this.drawButton('Play', 690, 365, 220, 58, () => (this.screen = 'story'), true);
    this.drawButton('How to play', 690, 438, 220, 54, () => (this.screen = 'how'));
    this.drawButton('Credits', 690, 507, 220, 54, () => (this.screen = 'credits'));
    ctx.fillStyle = '#6f7f99';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('OpenGame Game Jam #1 vertical slice', WORLD_W / 2, 845);
  }

  private drawHow(): void {
    this.drawPanel('How to play', [
      'Drag the work light along the floor. Drag its round handle to aim the beam.',
      'Drag the mirror onto the wall and rotate it with its handle or R.',
      'Press Space or Develop to switch the beam on. Paint develops where light lands.',
      'Match the faint chalk crown. Gold inside the stencil scores; overspray outside costs score.',
      'R rotates the selected prop. M selects the mirror. Z undoes the last action.',
      'C is a colour-gel stub for Level 2. Esc opens pause. A/D or arrows move Discobear.',
      'Win at 85% match. The scaffold and sign block light, so use the mirror bounce.'
    ]);
    this.drawButton('Back', 690, 744, 220, 54, () => (this.screen = 'title'));
  }

  private drawCredits(): void {
    this.drawPanel('Credits', [
      'Discobear: Afterglow — original game, character, code and greybox art created during the jam.',
      'Engine: TypeScript, Vite and plain Canvas 2D.',
      'No imported art, no external fonts, no network services, no tracking.',
      'Story text is placeholder and marked TBD for the jam rewrite.'
    ]);
    this.drawButton('Back', 690, 744, 220, 54, () => (this.screen = 'title'));
  }

  private drawStory(): void {
    this.drawCityBackdrop();
    ctx.fillStyle = 'rgba(8, 12, 22, 0.86)';
    this.roundRect(440, 175, 720, 430, 24, true);
    ctx.strokeStyle = '#64718e';
    ctx.lineWidth = 3;
    this.roundRect(440, 175, 720, 430, 24, false);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f7ca45';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillText(this.level.name.toUpperCase(), WORLD_W / 2, 248);
    ctx.fillStyle = '#e6ebf5';
    ctx.font = '28px system-ui, sans-serif';
    ctx.fillText('Story text TBD', WORLD_W / 2, 342);
    ctx.fillStyle = '#8f9bb2';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Placeholder story card — final text is being rewritten.', WORLD_W / 2, 392);
    this.drawButton('Start Level 1', 655, 485, 290, 60, () => this.startLevel(), true);
    this.drawButton('Back', 690, 654, 220, 52, () => (this.screen = 'title'));
  }

  private drawResults(): void {
    this.drawCityBackdrop();
    ctx.fillStyle = 'rgba(7, 11, 19, 0.9)';
    this.roundRect(455, 145, 690, 575, 26, true);
    ctx.strokeStyle = '#f7ca45';
    ctx.lineWidth = 4;
    this.roundRect(455, 145, 690, 575, 26, false);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f7ca45';
    ctx.font = '900 48px system-ui, sans-serif';
    ctx.fillText('MURAL COMPLETE', WORLD_W / 2, 235);
    ctx.fillStyle = '#edf2ff';
    ctx.font = '700 72px system-ui, sans-serif';
    ctx.fillText(`${this.finalMatch.toFixed(1)}%`, WORLD_W / 2, 330);
    ctx.fillStyle = '#aeb9cf';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('match with the chalk crown', WORLD_W / 2, 370);
    ctx.font = '21px system-ui, sans-serif';
    ctx.fillText('Props used: white work light + mirror', WORLD_W / 2, 435);
    ctx.fillText('More streets coming', WORLD_W / 2, 480);
    this.drawButton('Replay', 650, 535, 300, 56, () => this.startLevel(), true);
    this.drawButton('Back to title', 650, 610, 300, 54, () => {
      this.resetLevel();
      this.screen = 'title';
    });
  }

  private drawPlay(time: number): void {
    this.drawRoom();
    this.drawWall();
    this.drawMuralAndStencil();
    this.drawBlockers();
    this.drawBeam();
    this.drawProps(time);
    this.drawBear(this.bearX, 792, 0.72, time);
    this.drawHud();
    if (this.paused) {
      this.buttons = [];
      this.drawPause();
    }
  }

  private drawRoom(): void {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = '#171e2d';
    ctx.fillRect(0, 700, WORLD_W, 200);
    ctx.fillStyle = '#202939';
    for (let x = 0; x < WORLD_W; x += 92) ctx.fillRect(x, 700, 3, 200);
    ctx.fillStyle = '#0b0f18';
    ctx.fillRect(0, 704, WORLD_W, 8);
  }

  private drawWall(): void {
    const wall = this.level.wall;
    ctx.fillStyle = '#303743';
    ctx.fillRect(wall.x - 20, wall.y - 20, wall.w + 40, wall.h + 40);
    ctx.fillStyle = '#454a52';
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 2;
    for (let y = wall.y + 34; y < wall.y + wall.h; y += 42) {
      ctx.beginPath();
      ctx.moveTo(wall.x, y);
      ctx.lineTo(wall.x + wall.w, y);
      ctx.stroke();
    }
    for (let x = wall.x + 44; x < wall.x + wall.w; x += 88) {
      ctx.beginPath();
      ctx.moveTo(x, wall.y);
      ctx.lineTo(x, wall.y + wall.h);
      ctx.stroke();
    }
  }

  private drawMuralAndStencil(): void {
    const wall = this.level.wall;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.muralCanvas, wall.x, wall.y, wall.w, wall.h);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(232, 238, 244, 0.35)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 9]);
    for (const zone of this.level.crownZones) {
      ctx.beginPath();
      zone.points.forEach((p, index) => (index === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(232,238,244,0.28)';
    ctx.font = '18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('chalk crown stencil', 830, 635);
    ctx.restore();
  }

  private drawBlockers(): void {
    for (const [index, blocker] of this.level.blockers.entries()) {
      ctx.fillStyle = index === 0 ? '#202631' : '#272230';
      ctx.fillRect(blocker.x, blocker.y, blocker.w, blocker.h);
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 3;
      ctx.strokeRect(blocker.x, blocker.y, blocker.w, blocker.h);
      ctx.fillStyle = '#7c8698';
      ctx.font = '15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(index === 0 ? 'scaffold' : 'sign', blocker.x + blocker.w / 2, blocker.y + blocker.h / 2 + 5);
    }
  }

  private drawBeam(): void {
    const active = this.beamOn;
    const preview = this.selected === 'light' || this.dragMode !== null;
    if (!active && !preview) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const path of this.beamTrace.paths) {
      if (path.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(path[0].x, path[0].y);
      for (let i = 1; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y);
      ctx.strokeStyle = active ? 'rgba(255, 232, 140, 0.18)' : 'rgba(178, 210, 255, 0.075)';
      ctx.lineWidth = active ? 18 : 12;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = active ? 'rgba(255, 250, 205, 0.34)' : 'rgba(205, 225, 255, 0.16)';
      ctx.lineWidth = active ? 5 : 3;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawProps(time: number): void {
    const light = this.light;
    const mirror = this.mirror;
    const pulse = 1 + Math.sin(time / 180) * 0.08;

    ctx.strokeStyle = '#77838f';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(light.pos.x, light.pos.y + 8);
    ctx.lineTo(light.pos.x - 30, light.pos.y + 58);
    ctx.moveTo(light.pos.x, light.pos.y + 8);
    ctx.lineTo(light.pos.x + 30, light.pos.y + 58);
    ctx.moveTo(light.pos.x, light.pos.y + 8);
    ctx.lineTo(light.pos.x, light.pos.y + 62);
    ctx.stroke();

    ctx.save();
    ctx.translate(light.pos.x, light.pos.y);
    ctx.rotate(light.angle);
    ctx.fillStyle = this.beamOn ? '#ffda64' : '#6f7887';
    this.roundRect(-10, -20, 48, 40, 8, true);
    ctx.fillStyle = this.beamOn ? '#fff2aa' : '#a8b0bd';
    ctx.fillRect(28, -13, 14, 26);
    ctx.restore();

    const lightHandle = this.lightHandle();
    ctx.fillStyle = this.selected === 'light' ? '#f7ca45' : '#aeb9cf';
    ctx.beginPath();
    ctx.arc(lightHandle.x, lightHandle.y, 13 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    ctx.stroke();

    const [a, b] = mirrorEnds(mirror);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#29313e';
    ctx.lineWidth = 19;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = '#a9d8ff';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x + 8, a.y + 8);
    ctx.lineTo(b.x + 8, b.y + 8);
    ctx.stroke();

    const mirrorHandle = this.mirrorHandle();
    ctx.fillStyle = this.selected === 'mirror' ? '#f7ca45' : '#aeb9cf';
    ctx.beginPath();
    ctx.arc(mirrorHandle.x, mirrorHandle.y, 13 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  private drawBear(x: number, y: number, scale: number, time: number): void {
    const bob = Math.sin(time / 230) * 2;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(scale * this.bearDir, scale);
    ctx.fillStyle = '#5b6575';
    ctx.beginPath();
    ctx.arc(0, -45, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-24, -70, 13, 0, Math.PI * 2);
    ctx.arc(24, -70, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#788498';
    ctx.beginPath();
    ctx.ellipse(0, 2, 34, 45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d7dce5';
    ctx.beginPath();
    ctx.ellipse(0, -36, 17, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(-10, -51, 3.5, 0, Math.PI * 2);
    ctx.arc(10, -51, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f7ca45';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-23, -84);
    ctx.lineTo(-10, -68);
    ctx.lineTo(0, -88);
    ctx.lineTo(11, -68);
    ctx.lineTo(24, -84);
    ctx.stroke();
    ctx.restore();
  }

  private drawHud(): void {
    const score = this.score();
    ctx.fillStyle = 'rgba(6, 10, 18, 0.78)';
    ctx.fillRect(0, 0, WORLD_W, 76);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f7ca45';
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.fillText(this.level.name.toUpperCase(), 28, 33);
    ctx.fillStyle = '#aeb9cf';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Place light + mirror, then develop the hidden crown', 28, 59);

    ctx.textAlign = 'right';
    ctx.fillStyle = score.match >= this.level.winThreshold ? '#8dffb0' : '#edf2ff';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText(`${score.match.toFixed(1)}%`, 1088, 35);
    ctx.fillStyle = '#8f9bb2';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`target ${this.level.winThreshold}%`, 1088, 59);

    this.drawButton(this.beamOn ? 'Beam on' : 'Develop', 1130, 14, 128, 44, () => this.toggleBeam(), true);
    this.drawButton('Undo Z', 1270, 14, 96, 44, () => this.undo());
    this.drawButton('Restart', 1378, 14, 100, 44, () => {
      this.saveSnapshot();
      this.resetLevel();
      this.screen = 'play';
    });
    this.drawButton('Menu', 1490, 14, 82, 44, () => (this.paused = true));

    ctx.fillStyle = '#75839a';
    ctx.font = '16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Drag props • handles rotate • R rotate • M mirror • Space develop • Z undo • Esc pause', WORLD_W / 2, 874);
    if (this.toast) {
      ctx.fillStyle = 'rgba(11, 16, 27, 0.9)';
      this.roundRect(570, 92, 460, 42, 20, true);
      ctx.fillStyle = '#dce8ff';
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText(this.toast, WORLD_W / 2, 120);
    }
  }

  private drawPause(): void {
    ctx.fillStyle = 'rgba(3, 5, 9, 0.66)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = 'rgba(13, 19, 31, 0.95)';
    this.roundRect(575, 245, 450, 350, 24, true);
    ctx.strokeStyle = '#64718e';
    ctx.lineWidth = 3;
    this.roundRect(575, 245, 450, 350, 24, false);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#edf2ff';
    ctx.font = '800 38px system-ui, sans-serif';
    ctx.fillText('Paused', WORLD_W / 2, 320);
    this.drawButton('Resume', 675, 365, 250, 54, () => (this.paused = false), true);
    this.drawButton('Restart', 675, 438, 250, 54, () => {
      this.resetLevel();
      this.screen = 'play';
    });
    this.drawButton('Back to title', 675, 511, 250, 54, () => {
      this.resetLevel();
      this.screen = 'title';
    });
  }

  private drawCityBackdrop(): void {
    ctx.fillStyle = '#0b101c';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    for (let i = 0; i < 28; i++) {
      const x = i * 62 + (i % 3) * 11;
      const h = 170 + ((i * 47) % 180);
      ctx.fillStyle = i % 2 ? '#111827' : '#151d2c';
      ctx.fillRect(x, 700 - h, 54, h);
      ctx.fillStyle = 'rgba(247,202,69,0.12)';
      for (let y = 700 - h + 24; y < 680; y += 38) ctx.fillRect(x + 13, y, 8, 12);
    }
    ctx.fillStyle = '#080b12';
    ctx.fillRect(0, 700, WORLD_W, 200);
  }

  private drawPanel(title: string, lines: string[]): void {
    this.drawCityBackdrop();
    ctx.fillStyle = 'rgba(8, 12, 22, 0.88)';
    this.roundRect(355, 105, 890, 610, 24, true);
    ctx.strokeStyle = '#64718e';
    ctx.lineWidth = 3;
    this.roundRect(355, 105, 890, 610, 24, false);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f7ca45';
    ctx.font = '800 42px system-ui, sans-serif';
    ctx.fillText(title, WORLD_W / 2, 180);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dbe3f2';
    ctx.font = '22px system-ui, sans-serif';
    lines.forEach((line, index) => ctx.fillText(line, 430, 255 + index * 58));
  }

  private drawButton(label: string, x: number, y: number, w: number, h: number, action: () => void, accent = false): void {
    this.buttons.push({ label, x, y, w, h, action, accent });
    ctx.fillStyle = accent ? '#f7ca45' : '#263147';
    this.roundRect(x, y, w, h, 13, true);
    ctx.strokeStyle = accent ? '#fff0a8' : '#58677f';
    ctx.lineWidth = 2;
    this.roundRect(x, y, w, h, 13, false);
    ctx.fillStyle = accent ? '#15110a' : '#e4ebf8';
    ctx.font = `700 ${h > 50 ? 22 : 16}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h / 2 + (h > 50 ? 8 : 6));
  }

  private roundRect(x: number, y: number, w: number, h: number, radius: number, fill: boolean): void {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    if (fill) ctx.fill();
    else ctx.stroke();
  }

  public debugSnapshot() {
    return {
      screen: this.screen,
      score: this.score(),
      beamOn: this.beamOn,
      fps: this.fps,
      startTimestamp: this.startTimestamp,
      light: this.light,
      mirror: this.mirror
    };
  }
}

const game = new AfterglowGame();
(window as unknown as { __afterglow: AfterglowGame }).__afterglow = game;
