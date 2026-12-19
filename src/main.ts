import './style.css';
import { level1, levels } from './data/levels.ts';
import {
  bitForColour,
  clamp,
  createMasks,
  dist,
  mirrorEnds,
  pointInRect,
  scoreDeveloped,
  traceBeam
} from './game/geometry.ts';
import type { BeamTrace } from './game/geometry.ts';
import { applyZoneCompletions, isPropUnlocked, propsUnlockedByZone, tickGenerator, zoneProgresses } from './game/progression.ts';
import { climbLadderY, withinLadderVerticalRange } from './game/traversal.ts';
import type { GelColour, LevelData, LightProp, MirrorProp, Rect, Vec } from './game/types.ts';

type Screen = 'title' | 'how' | 'credits' | 'map' | 'story' | 'play' | 'results';
type PlayMode = 'explore' | 'setup' | 'walkout';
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
  lights: LightProp[];
  mirror: MirrorProp;
  developed: Uint8Array;
  bearX: number;
  bearY: number;
  fuel: number;
  activeGels: GelColour[];
  completedZones: string[];
}

interface Selection {
  type: 'light' | 'mirror';
  index: number;
}

interface ColouredTrace {
  light: LightProp;
  trace: BeamTrace;
}

const WORLD_W = 1600;
const WORLD_H = 900;
const MURAL_SCALE = 4;
const canvasElement = document.querySelector<HTMLCanvasElement>('#game');
if (!canvasElement) throw new Error('Missing game canvas');
const canvas: HTMLCanvasElement = canvasElement;
const context2d = canvas.getContext('2d', { alpha: false });
if (!context2d) throw new Error('Canvas 2D is unavailable');
const ctx: CanvasRenderingContext2D = context2d;

class AfterglowGame {
  private levelIndex = 0;
  private level: LevelData = level1;
  private masks = createMasks(level1);
  private lights: LightProp[] = [];
  private mirror: MirrorProp = structuredClone(level1.mirrorStart);
  private developed = new Uint8Array(level1.grid.cols * level1.grid.rows);
  private muralCanvas = document.createElement('canvas');
  private muralCtx: CanvasRenderingContext2D;
  private screen: Screen = 'title';
  private mode: PlayMode = 'explore';
  private paused = false;
  private buttons: Button[] = [];
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private selected: Selection | null = null;
  private dragMode: DragMode = null;
  private dragIndex = 0;
  private dragOffset: Vec = { x: 0, y: 0 };
  private dragRotationOffset = 0;
  private undoStack: Snapshot[] = [];
  private keys = new Set<string>();
  private bearX = 170;
  private bearY = 792;
  private bearDir = 1;
  private bearMoving = false;
  private beamOn = false;
  private beamTraces: ColouredTrace[] = [];
  private beamDirty = true;
  private toast = '';
  private toastUntil = 0;
  private lastTime = performance.now();
  private fps = 60;
  private finalMatch = 0;
  private startTimestamp = performance.now();
  private inventory = new Set<string>();
  private completedLevels = new Set<number>();
  private cart: Rect | null = null;
  private fuel = 0;
  private activeGels = new Set<GelColour>();
  private completedZones = new Set<string>();
  private kitAutoOpenBlocked = false;

  constructor() {
    const muralContext = this.muralCanvas.getContext('2d');
    if (!muralContext) throw new Error('Mural canvas unavailable');
    this.muralCtx = muralContext;
    this.resetLevel();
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
    const cssScale = Math.min(window.innerWidth / WORLD_W, window.innerHeight / WORLD_H);
    const cssWidth = Math.max(1, Math.floor(WORLD_W * cssScale));
    const cssHeight = Math.max(1, Math.floor(WORLD_H * cssScale));
    const pixelRatio = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(cssWidth * pixelRatio));
    canvas.height = Math.max(1, Math.round(cssHeight * pixelRatio));
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    canvas.style.left = `${Math.floor((window.innerWidth - cssWidth) / 2)}px`;
    canvas.style.top = `${Math.floor((window.innerHeight - cssHeight) / 2)}px`;
    this.scale = canvas.width / WORLD_W;
    this.offsetX = 0;
    this.offsetY = 0;
  }

  private toWorld(event: PointerEvent): Vec {
    const rect = canvas.getBoundingClientRect();
    const dprX = canvas.width / rect.width;
    const dprY = canvas.height / rect.height;
    return {
      x: ((event.clientX - rect.left) * dprX - this.offsetX) / this.scale,
      y: ((event.clientY - rect.top) * dprY - this.offsetY) / this.scale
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

    if (this.mode === 'walkout') {
      this.bearMoving = true;
      this.bearDir = 1;
      this.bearX = clamp(this.bearX + 235 * dt, 0, this.level.exitX ?? 1460);
      if (this.bearX >= (this.level.exitX ?? 1460) - 2) {
        this.bearMoving = false;
        this.screen = 'results';
      }
    } else {
      this.updateBearMovement(dt);
      if (this.level.id === level1.id && this.mode === 'explore' && this.level.kitPosition) {
        const kitDistance = dist({ x: this.bearX, y: this.bearY }, this.level.kitPosition);
        if (kitDistance > 130) this.kitAutoOpenBlocked = false;
        if (kitDistance < 90 && !this.kitAutoOpenBlocked) {
          this.mode = 'setup';
          this.showToast('Light kit open — drag props into place');
        }
      }
    }

    if (this.beamOn && this.level.generator && this.fuel > 0) {
      const tick = tickGenerator(this.fuel, dt, this.beamOn);
      this.fuel = tick.fuel;
      this.beamOn = tick.beamOn;
      if (this.fuel === 0) {
        this.activeGels.clear();
        this.showToast('The generator is dark — pull-start it again');
      }
    }

    if (this.beamDirty) {
      const activeLights = this.lights.filter((light) => light.placed);
      const traceMirror = this.mirror.placed
        ? this.mirror
        : { ...this.mirror, pos: { x: -1000, y: -1000 } };
      const stencilOpenings = this.level.stencilMask && this.inventory.has(this.level.stencilMask.id)
        ? this.level.stencilMask.openings
        : undefined;
      this.beamTraces = activeLights.map((light) => ({
        light,
        trace: traceBeam(this.level, this.masks, light, traceMirror, 43, stencilOpenings)
      }));
      this.beamDirty = false;
    }
    if (time > this.toastUntil) this.toast = '';
    if (!this.beamOn || !this.lightsPowered()) return;

    let changed = false;
    for (const { light, trace } of this.beamTraces) {
      if (!this.activeGels.has(light.colour ?? 'gold')) continue;
      const bit = bitForColour(light.colour);
      for (const cell of trace.cells) {
        if (!this.masks.hidden[cell]) continue;
        const next = this.developed[cell] | bit;
        if (next === this.developed[cell]) continue;
        this.developed[cell] = next;
        this.paintCell(cell);
        changed = true;
      }
    }
    if (changed) {
      const score = this.score();
      if (this.level.theme === 'rooftop') this.updateZoneCompletion();
      else if (score.match >= this.level.winThreshold) this.completeLevel(score.match);
    }
  }

  private updateZoneCompletion(): void {
    if (!this.level.generator) return;
    const result = applyZoneCompletions(
      zoneProgresses(this.developed, this.masks, this.level),
      this.completedZones,
      this.fuel,
      this.level.generator.duration,
      this.level.generator.topUp ?? this.level.generator.duration * 0.4,
      this.level.zoneWinThreshold ?? this.level.winThreshold
    );
    this.completedZones = result.completedZoneIds;
    this.fuel = result.fuel;
    if (result.newlyCompletedZoneIds.length > 0 && !result.allComplete) {
      const unlocked = result.newlyCompletedZoneIds.flatMap((zoneId) => propsUnlockedByZone(this.level, zoneId));
      if (unlocked.length > 0) {
        const names = unlocked.map((spot) => spot.label).join(' and ');
        this.showToast(`Relay powered — rooftop cable unlocks the ${names}`);
      } else {
        this.showToast('Relay powered — generator fuel topped up');
      }
    }
    if (result.allComplete) {
      const progresses = zoneProgresses(this.developed, this.masks, this.level);
      const average = progresses.reduce((sum, progress) => sum + progress.match, 0) / progresses.length;
      this.completeLevel(average);
    }
  }

  private completeLevel(match: number): void {
    this.finalMatch = match;
    this.beamOn = false;
    this.activeGels.clear();
    this.completedLevels.add(this.levelIndex);
    this.mode = 'walkout';
    this.selected = null;
    this.dragMode = null;
    this.showToast(this.level.theme === 'rooftop' ? 'Sunrise opens the circuit' : 'The light path switches on');
  }

  private updateBearMovement(dt: number): void {
    const left = this.keys.has('arrowleft') || this.keys.has('a');
    const right = this.keys.has('arrowright') || this.keys.has('d');
    const up = this.keys.has('arrowup') || this.keys.has('w');
    const down = this.keys.has('arrowdown') || this.keys.has('s');
    let dx = (right ? 1 : 0) - (left ? 1 : 0);
    let dy = (down ? 1 : 0) - (up ? 1 : 0);
    if (this.level.theme === 'rooftop' && !this.onRooftopPlatform()) dx = 0;
    const ladder = this.level.theme === 'rooftop' && dy !== 0 ? this.nearRooftopLadder() : null;
    if (ladder) dx = 0;
    if (this.level.theme === 'rooftop' && dy !== 0 && !ladder) dy = 0;
    this.bearMoving = dx !== 0 || dy !== 0;
    if (!this.bearMoving) return;
    const length = Math.hypot(dx, dy) || 1;
    const speed = 270;
    const stepX = (dx / length) * speed * dt;
    const stepY = (dy / length) * speed * dt;
    if (dx !== 0) this.bearDir = dx > 0 ? 1 : -1;
    const minY = this.level.theme === 'courtyard' ? 742 : this.level.theme === 'rooftop' ? 450 : 505;
    const rooftopRange = this.rooftopHorizontalRange();
    const nx = clamp(this.bearX + stepX, rooftopRange.min, rooftopRange.max);
    let ny = clamp(this.bearY + stepY, minY, 850);
    if (ladder) ny = climbLadderY(this.bearY, ny - this.bearY, ladder, dy);

    if (this.cart && this.rectsIntersect(this.bearBox(nx, ny), this.cart)) {
      this.cart.x = clamp(this.cart.x + stepX, 880, 1225);
      this.cart.y = clamp(this.cart.y + stepY, 690, 812);
    }
    if (!this.collidesWithWorld(nx, this.bearY)) this.bearX = nx;
    if (!this.collidesWithWorld(this.bearX, ny)) this.bearY = ny;
  }

  private onRooftopPlatform(): boolean {
    if (this.level.theme !== 'rooftop') return true;
    return (this.level.fireEscape?.platforms ?? []).some((platform) => Math.abs(platform.y - this.bearY) <= 4);
  }

  private rooftopHorizontalRange(): { min: number; max: number } {
    const platforms = this.level.fireEscape?.platforms ?? [];
    if (this.level.theme !== 'rooftop' || platforms.length === 0) return { min: 55, max: 1535 };
    const nearest = platforms.reduce((best, platform) =>
      Math.abs(platform.y - this.bearY) < Math.abs(best.y - this.bearY) ? platform : best
    );
    return { min: nearest.x + 12, max: nearest.x + nearest.w - 12 };
  }

  private nearRooftopLadder(): Rect | null {
    return (this.level.fireEscape?.ladders ?? []).find(
      (ladder) =>
        this.bearX >= ladder.x - 28 &&
        this.bearX <= ladder.x + ladder.w + 28 &&
        withinLadderVerticalRange(this.bearY, ladder)
    ) ?? null;
  }

  private bearBox(x: number, y: number): Rect {
    return { x: x - 20, y: y - 72, w: 40, h: 72 };
  }

  private rectsIntersect(a: Rect, b: Rect): boolean {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  private collidesWithWorld(x: number, y: number): boolean {
    const box = this.bearBox(x, y);
    if (this.level.theme !== 'market') return false;
    for (const stall of this.level.stalls ?? []) {
      const counter = { x: stall.x, y: stall.y + 104, w: stall.w, h: 66 };
      if (this.rectsIntersect(box, counter)) return true;
    }
    return false;
  }

  private keyDown(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) event.preventDefault();
    this.keys.add(key);

    if (this.screen === 'title' && key === 'enter' && !event.repeat) {
      this.selectLevel(0);
      return;
    }
    if (this.screen === 'map' && key === 'enter' && !event.repeat) {
      this.selectLevel(this.firstIncompleteLevel());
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
    if (this.mode === 'walkout') return;
    if (event.repeat && key !== 'r') return;
    if (key === 'e') {
      this.interact();
      return;
    }
    if (this.mode !== 'setup') return;
    if (key === ' ') this.toggleBeam();
    if (key === '1') this.toggleGel('gold');
    if (key === '2') this.toggleGel('magenta');
    if (key === '3') this.toggleGel('cyan');
    if (key === 'z') this.undo();
    if (key === 'm') {
      if (this.mirror.placed) {
        this.selected = { type: 'mirror', index: 0 };
        this.showToast('Mirror selected — drag it or rotate with R');
      }
    }
    if (key === 'r') this.rotateSelected(event.shiftKey ? -1 : 1, !event.repeat);
  }

  private interact(): void {
    const bear = { x: this.bearX, y: this.bearY };
    for (const spot of this.level.propSpots ?? []) {
      if (this.inventory.has(spot.id) || dist(bear, spot.pos) > 82) continue;
      if (!isPropUnlocked(spot, this.completedZones)) {
        this.showToast('Power the previous rooftop relay to unlock this kit piece');
        return;
      }
      if (spot.high && !this.highShelfReachable()) {
        this.showToast('Push the handcart under the high shelf first');
        return;
      }
      this.inventory.add(spot.id);
      if (spot.kind === 'light') {
        const light = this.lights.find((item) => item.id === spot.id);
        if (light) light.placed = true;
      }
      if (spot.kind === 'mirror') this.mirror.placed = true;
      this.beamDirty = true;
      this.showToast(`${spot.label} packed into the kit`);
      return;
    }

    if (this.level.generator && dist(bear, this.level.generator.pos) < 92) {
      this.fuel = this.level.generator.duration;
      this.showToast('Generator running — the bulb shows remaining fuel');
      return;
    }

    if (this.level.kitPosition && dist(bear, this.level.kitPosition) < 120) {
      const leavingSetup = this.mode === 'setup';
      this.mode = leavingSetup ? 'explore' : 'setup';
      this.kitAutoOpenBlocked = leavingSetup;
      this.showToast(this.mode === 'setup' ? 'Light setup mode' : 'Exploring — E near the shutters returns to setup');
      return;
    }
    this.showToast(
      this.level.theme === 'market'
        ? 'Search the stalls for light-kit props'
        : this.level.theme === 'rooftop'
          ? 'Climb the fire-escape ladders. Power each relay to unlock the next kit piece'
          : 'Walk to the light kit'
    );
  }

  private highShelfReachable(): boolean {
    if (!this.level.highShelf || !this.cart) return false;
    return this.cart.x + this.cart.w >= this.level.highShelf.x - 8;
  }

  private pointerDown(event: PointerEvent): void {
    const p = this.toWorld(event);
    for (const button of this.buttons) {
      if (pointInRect(p, button)) {
        button.action();
        return;
      }
    }
    if (this.screen !== 'play' || this.paused || this.mode !== 'setup') return;

    for (let index = this.lights.length - 1; index >= 0; index--) {
      const light = this.lights[index];
      if (!light.placed) continue;
      const handle = this.lightHandle(light);
      if (dist(p, handle) < 25) {
        this.saveSnapshot();
        this.selected = { type: 'light', index };
        this.dragIndex = index;
        this.dragMode = 'rotate-light';
        this.dragRotationOffset = light.angle - Math.atan2(p.y - light.pos.y, p.x - light.pos.x);
        canvas.setPointerCapture(event.pointerId);
        return;
      }
    }
    if (this.mirror.placed) {
      const mirrorHandle = this.mirrorHandle();
      if (dist(p, mirrorHandle) < 25) {
        this.saveSnapshot();
        this.selected = { type: 'mirror', index: 0 };
        this.dragMode = 'rotate-mirror';
        this.dragRotationOffset = this.mirror.angle - Math.atan2(p.y - this.mirror.pos.y, p.x - this.mirror.pos.x);
        canvas.setPointerCapture(event.pointerId);
        return;
      }
    }
    for (let index = this.lights.length - 1; index >= 0; index--) {
      const light = this.lights[index];
      if (!light.placed) continue;
      if (dist(p, light.pos) < 42) {
        this.saveSnapshot();
        this.selected = { type: 'light', index };
        this.dragIndex = index;
        this.dragMode = 'move-light';
        this.dragOffset = { x: p.x - light.pos.x, y: p.y - light.pos.y };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
    }
    if (this.mirror.placed && (dist(p, this.mirror.pos) < 48 || this.nearMirror(p))) {
      this.saveSnapshot();
      this.selected = { type: 'mirror', index: 0 };
      this.dragMode = 'move-mirror';
      this.dragOffset = { x: p.x - this.mirror.pos.x, y: p.y - this.mirror.pos.y };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    this.selected = null;
  }

  private pointerMove(event: PointerEvent): void {
    if (!this.dragMode || this.screen !== 'play' || this.paused || this.mode !== 'setup') return;
    const p = this.toWorld(event);
    if (this.dragMode === 'move-light') {
      const light = this.lights[this.dragIndex];
      light.pos.x = clamp(p.x - this.dragOffset.x, this.level.lightBounds.x, this.level.lightBounds.x + this.level.lightBounds.w);
      light.pos.y = clamp(p.y - this.dragOffset.y, this.level.lightBounds.y, this.level.lightBounds.y + this.level.lightBounds.h);
    } else if (this.dragMode === 'move-mirror') {
      this.mirror.pos.x = clamp(p.x - this.dragOffset.x, this.level.mirrorBounds.x, this.level.mirrorBounds.x + this.level.mirrorBounds.w);
      this.mirror.pos.y = clamp(p.y - this.dragOffset.y, this.level.mirrorBounds.y, this.level.mirrorBounds.y + this.level.mirrorBounds.h);
    } else if (this.dragMode === 'rotate-light') {
      const light = this.lights[this.dragIndex];
      light.angle = Math.atan2(p.y - light.pos.y, p.x - light.pos.x) + this.dragRotationOffset;
    } else if (this.dragMode === 'rotate-mirror') {
      this.mirror.angle = Math.atan2(p.y - this.mirror.pos.y, p.x - this.mirror.pos.x) + this.dragRotationOffset;
    }
    this.beamDirty = true;
  }

  private pointerUp(): void {
    this.dragMode = null;
  }

  private selectLevel(index: number): void {
    this.levelIndex = clamp(index, 0, levels.length - 1);
    this.level = levels[this.levelIndex];
    this.masks = createMasks(this.level);
    this.screen = 'story';
  }

  private firstIncompleteLevel(): number {
    for (let i = 0; i < levels.length; i++) if (!this.completedLevels.has(i)) return i;
    return levels.length - 1;
  }

  private startLevel(): void {
    this.resetLevel();
    this.screen = 'play';
    this.startTimestamp = performance.now();
  }

  private resetLevel(): void {
    this.lights = [this.level.lightStart, ...(this.level.extraLights ?? [])].map((light) => structuredClone(light));
    this.mirror = structuredClone(this.level.mirrorStart);
    this.developed = new Uint8Array(this.level.grid.cols * this.level.grid.rows);
    this.undoStack = [];
    this.bearX = this.level.theme === 'market' ? 55 : 170;
    this.bearY = this.level.theme === 'courtyard' ? 792 : 790;
    this.bearDir = 1;
    this.bearMoving = false;
    this.mode = 'explore';
    this.beamOn = false;
    this.activeGels.clear();
    this.completedZones.clear();
    this.paused = false;
    this.finalMatch = 0;
    this.toast = '';
    this.toastUntil = 0;
    this.selected = null;
    this.dragMode = null;
    this.inventory = new Set<string>();
    this.cart = this.level.cart ? structuredClone(this.level.cart) : null;
    this.fuel = 0;
    this.kitAutoOpenBlocked = false;
    this.beamDirty = true;
    this.muralCanvas.width = Math.max(1, Math.round(this.level.wall.w * MURAL_SCALE));
    this.muralCanvas.height = Math.max(1, Math.round(this.level.wall.h * MURAL_SCALE));
    this.muralCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.muralCtx.imageSmoothingEnabled = true;
    this.muralCtx.clearRect(0, 0, this.muralCanvas.width, this.muralCanvas.height);
  }

  private lightsPowered(): boolean {
    return !this.level.generator || this.fuel > 0;
  }

  private toggleBeam(): void {
    if (!this.lightsPowered()) {
      this.showToast('Pull-start the generator before switching on the work lights');
      return;
    }
    if (this.activeGels.size === 0) {
      const colours = new Set<GelColour>();
      for (const light of this.lights) if (light.placed) colours.add(light.colour ?? 'gold');
      if (colours.size === 0) {
        this.showToast('Find a work light before developing');
        return;
      }
      this.saveSnapshot();
      this.activeGels = colours;
      this.beamOn = true;
    } else {
      this.activeGels.clear();
      this.beamOn = false;
    }
    this.showToast(this.beamOn ? 'Light developing paint — 1/2/3 choose gels' : 'Light paused — aim the next beam');
  }

  private toggleGel(colour: GelColour): void {
    if (!this.lightsPowered()) {
      this.showToast('Pull-start the generator before switching on the work lights');
      return;
    }
    const index = this.lights.findIndex((light) => light.placed && (light.colour ?? 'gold') === colour);
    if (index < 0) {
      this.showToast(`No placed ${colour} gel light yet`);
      return;
    }
    if (!this.activeGels.has(colour)) {
      this.saveSnapshot();
      this.activeGels.add(colour);
      this.selected = { type: 'light', index };
    } else {
      this.activeGels.delete(colour);
    }
    this.beamOn = this.activeGels.size > 0;
    this.showToast(`${colour[0].toUpperCase()}${colour.slice(1)} gel ${this.activeGels.has(colour) ? 'on' : 'off'}`);
  }

  private rotateSelected(direction: number, saveUndo = true): void {
    if (!this.selected) {
      this.showToast('Select the light or mirror first');
      return;
    }
    if (saveUndo) this.saveSnapshot();
    const amount = direction * (Math.PI / 24);
    if (this.selected.type === 'light') this.lights[this.selected.index].angle += amount;
    else this.mirror.angle += amount;
    this.beamDirty = true;
  }

  private saveSnapshot(): void {
    this.undoStack.push({
      lights: structuredClone(this.lights),
      mirror: structuredClone(this.mirror),
      developed: new Uint8Array(this.developed),
      bearX: this.bearX,
      bearY: this.bearY,
      fuel: this.fuel,
      activeGels: [...this.activeGels],
      completedZones: [...this.completedZones]
    });
    if (this.undoStack.length > 60) this.undoStack.shift();
  }

  private undo(): void {
    const snapshot = this.undoStack.pop();
    if (!snapshot) {
      this.showToast('Nothing to undo');
      return;
    }
    this.lights = snapshot.lights;
    this.mirror = snapshot.mirror;
    this.developed = new Uint8Array(snapshot.developed);
    this.bearX = snapshot.bearX;
    this.bearY = snapshot.bearY;
    this.fuel = snapshot.fuel;
    this.activeGels = new Set(snapshot.activeGels);
    this.completedZones = new Set(snapshot.completedZones);
    this.restoreCollectedProps();
    this.beamOn = this.activeGels.size > 0 && this.lightsPowered();
    this.beamDirty = true;
    this.repaintMural();
    this.showToast('Undone');
  }

  private restoreCollectedProps(): void {
    for (const spot of this.level.propSpots ?? []) {
      if (!this.inventory.has(spot.id)) continue;
      if (spot.kind === 'light') {
        const light = this.lights.find((item) => item.id === spot.id);
        if (light) light.placed = true;
      } else if (spot.kind === 'mirror') {
        this.mirror.placed = true;
      }
    }
  }

  private score() {
    return scoreDeveloped(this.developed, this.masks);
  }

  private colourForBits(bits: number): string {
    let r = 0;
    let g = 0;
    let b = 0;
    if (bits & bitForColour('gold')) {
      r += 248;
      g += 197;
      b += 48;
    }
    if (bits & bitForColour('magenta')) {
      r += 245;
      g += 54;
      b += 205;
    }
    if (bits & bitForColour('cyan')) {
      r += 45;
      g += 210;
      b += 245;
    }
    return `rgb(${Math.min(255, r)},${Math.min(255, g)},${Math.min(255, b)})`;
  }

  private paintCell(cell: number): void {
    const col = cell % this.level.grid.cols;
    const row = Math.floor(cell / this.level.grid.cols);
    const bits = this.developed[cell];
    if (!bits) return;
    const x = col * this.masks.cellW * MURAL_SCALE;
    const y = row * this.masks.cellH * MURAL_SCALE;
    const w = this.masks.cellW * MURAL_SCALE;
    const h = this.masks.cellH * MURAL_SCALE;
    const radius = Math.max(w, h) * 0.62;
    this.muralCtx.fillStyle = this.colourForBits(bits);
    this.muralCtx.beginPath();
    this.muralCtx.arc(x + w * 0.5, y + h * 0.5, radius, 0, Math.PI * 2);
    this.muralCtx.fill();
  }

  private repaintMural(): void {
    this.muralCtx.clearRect(0, 0, this.muralCanvas.width, this.muralCanvas.height);
    for (let i = 0; i < this.developed.length; i++) {
      if (this.developed[i]) this.paintCell(i);
    }
  }

  private showToast(text: string): void {
    this.toast = text;
    this.toastUntil = performance.now() + 2400;
  }

  private nearMirror(p: Vec): boolean {
    const [a, b] = mirrorEnds(this.mirror);
    const lengthSq = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = clamp(((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / lengthSq, 0, 1);
    return dist(p, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }) < 22;
  }

  private lightHandle(light: LightProp): Vec {
    return {
      x: clamp(light.pos.x + Math.cos(light.angle) * 74, 24, WORLD_W - 24),
      y: clamp(light.pos.y + Math.sin(light.angle) * 74, 24, WORLD_H - 24)
    };
  }

  private mirrorHandle(): Vec {
    return {
      x: clamp(this.mirror.pos.x + Math.cos(this.mirror.angle) * (this.mirror.length / 2 + 28), 24, WORLD_W - 24),
      y: clamp(this.mirror.pos.y + Math.sin(this.mirror.angle) * (this.mirror.length / 2 + 28), 24, WORLD_H - 24)
    };
  }

  private render(time: number): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#02040a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(this.scale, 0, 0, this.scale, this.offsetX, this.offsetY);
    this.buttons = [];

    if (this.screen === 'title') this.drawTitle(time);
    else if (this.screen === 'how') this.drawHow();
    else if (this.screen === 'credits') this.drawCredits();
    else if (this.screen === 'map') this.drawMap();
    else if (this.screen === 'story') this.drawStory();
    else if (this.screen === 'play') this.drawPlay(time);
    else this.drawResults();
  }

  private drawTitle(time: number): void {
    this.drawCityBackdrop();
    this.drawBear(1165, 620, 1.35, time);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f7ca45';
    ctx.font = '900 82px system-ui, sans-serif';
    ctx.fillText('DISCOBEAR', WORLD_W / 2, 185);
    ctx.fillStyle = '#c8d8ff';
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.fillText('AFTERGLOW', WORLD_W / 2, 242);
    ctx.fillStyle = '#aeb9cf';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('An action-adventure light circuit', WORLD_W / 2, 292);
    this.drawButton('Play', 690, 365, 220, 58, () => this.selectLevel(this.firstIncompleteLevel()), true);
    this.drawButton('Night map', 690, 438, 220, 54, () => (this.screen = 'map'));
    this.drawButton('How to play', 690, 507, 220, 54, () => (this.screen = 'how'));
    this.drawButton('Credits', 690, 576, 220, 54, () => (this.screen = 'credits'));
    ctx.fillStyle = '#6f7f99';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('OpenGame Game Jam #1', WORLD_W / 2, 845);
  }

  private drawHow(): void {
    this.drawPanel('How to play', [
      'Move Discobear with the arrow keys or WASD. Press E to use kits, props and the generator.',
      'Walk up to a light kit or shutter station to enter light-setup mode.',
      'Drag a work light or mirror. Drag a round handle, or press R, to turn it.',
      'Press Space to switch every placed beam. Press 1 for gold, 2 for magenta or 3 for cyan to fire one gel.',
      'The stencil mask clips light into its open shapes; colour choice decides which paint develops.',
      'In the market, find gels, the mirror and the stencil mask. The mask is required to win.',
      'On the rooftop, each powered relay lights a cable that unlocks the next light or mirror.',
      'Pull-start the generator for light. Finished rooftop relays top up fuel; darkness is never a fail state.',
      'Esc pauses. Lights, mirrors, colour gels, masks and shadows shape each mural.'
    ]);
    this.drawButton('Back', 690, 744, 220, 54, () => (this.screen = 'title'));
  }

  private drawCredits(): void {
    this.drawPanel('Credits', [
      'Discobear: Afterglow — original game, character, code and greybox art created during the jam.',
      'Engine: TypeScript, Vite and plain Canvas 2D.',
      'No imported art, no external fonts, no network services, no tracking.',
      'No sponsor credits are shown because no sponsor assets or services are in this build.'
    ]);
    this.drawButton('Back', 690, 744, 220, 54, () => (this.screen = 'title'));
  }

  private drawMap(): void {
    this.drawCityBackdrop();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f7ca45';
    ctx.font = '900 48px system-ui, sans-serif';
    ctx.fillText('THE AFTERGLOW CIRCUIT', WORLD_W / 2, 135);
    ctx.strokeStyle = 'rgba(247,202,69,0.42)';
    ctx.lineWidth = 6;
    ctx.setLineDash([18, 16]);
    ctx.beginPath();
    ctx.moveTo(365, 470);
    ctx.bezierCurveTo(580, 335, 855, 585, 1215, 405);
    ctx.stroke();
    ctx.setLineDash([]);

    const stations = [
      { x: 365, y: 470, label: 'Soho', level: 0 },
      { x: 800, y: 500, label: 'Lower East Side', level: 1 },
      { x: 1215, y: 405, label: 'Bushwick', level: 2 }
    ];
    for (const station of stations) {
      const lit = station.level >= 0 && this.completedLevels.has(station.level);
      ctx.fillStyle = lit ? '#f7ca45' : station.level >= 0 ? '#40506d' : '#263147';
      ctx.beginPath();
      ctx.arc(station.x, station.y, lit ? 31 : 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#dce8ff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#dce8ff';
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillText(station.label, station.x, station.y + 65);
      if (station.level >= 0) {
        this.drawButton(this.completedLevels.has(station.level) ? 'Replay' : 'Start', station.x - 72, station.y + 86, 144, 44, () => this.selectLevel(station.level), station.level === this.firstIncompleteLevel());
      }
    }
    this.drawButton('Back to title', 675, 765, 250, 54, () => (this.screen = 'title'));
  }

  private drawStory(): void {
    this.drawCityBackdrop();
    ctx.fillStyle = 'rgba(8, 12, 22, 0.88)';
    this.roundRect(380, 150, 840, 500, 24, true);
    ctx.strokeStyle = '#64718e';
    ctx.lineWidth = 3;
    this.roundRect(380, 150, 840, 500, 24, false);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f7ca45';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillText(this.level.name.toUpperCase(), WORLD_W / 2, 232);
    ctx.fillStyle = '#e6ebf5';
    ctx.font = '25px system-ui, sans-serif';
    this.drawWrappedText(this.level.story, WORLD_W / 2, 315, 680, 38, 'center');
    this.drawButton('Start station', 655, 505, 290, 60, () => this.startLevel(), true);
    this.drawButton('Back', 690, 674, 220, 52, () => (this.screen = 'title'));
  }

  private drawResults(): void {
    if (this.level.theme === 'rooftop') this.drawSunriseBackdrop();
    else this.drawCityBackdrop();
    ctx.fillStyle = 'rgba(7, 11, 19, 0.9)';
    this.roundRect(455, 125, 690, 620, 26, true);
    ctx.strokeStyle = '#f7ca45';
    ctx.lineWidth = 4;
    this.roundRect(455, 125, 690, 620, 26, false);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f7ca45';
    ctx.font = '900 45px system-ui, sans-serif';
    ctx.fillText(this.level.theme === 'rooftop' ? 'SUNRISE' : 'STATION LIT', WORLD_W / 2, 205);
    ctx.fillStyle = '#edf2ff';
    ctx.font = '700 68px system-ui, sans-serif';
    ctx.fillText(`${this.finalMatch.toFixed(1)}%`, WORLD_W / 2, 292);
    ctx.fillStyle = '#aeb9cf';
    ctx.font = '23px system-ui, sans-serif';
    ctx.fillText('match with the stencil', WORLD_W / 2, 330);
    ctx.fillStyle = '#e6ebf5';
    ctx.font = '22px system-ui, sans-serif';
    this.drawWrappedText(this.level.winText, WORLD_W / 2, 390, 555, 32, 'center');
    ctx.fillStyle = '#aeb9cf';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`Props used: ${this.placedPropCount()}`, WORLD_W / 2, 500);
    const hasNext = this.levelIndex + 1 < levels.length;
    this.drawButton(hasNext ? 'Next station' : 'Night map', 650, 535, 300, 56, () => {
      if (hasNext) this.selectLevel(this.levelIndex + 1);
      else this.screen = 'map';
    }, true);
    this.drawButton('Replay', 650, 610, 300, 54, () => this.startLevel());
    this.drawButton('Title', 650, 679, 300, 52, () => {
      this.resetLevel();
      this.screen = 'title';
    });
  }

  private placedPropCount(): number {
    let count = this.lights.filter((light) => light.placed).length;
    if (this.mirror.placed) count++;
    for (const spot of this.level.propSpots ?? []) {
      if (spot.kind === 'mask' && this.inventory.has(spot.id)) count++;
    }
    return count;
  }

  private drawPlay(time: number): void {
    this.drawScene(time);
    this.drawWall();
    this.drawMuralAndStencil();
    this.drawBlockers();
    this.drawLevelObjects(time);
    this.drawBeam();
    if (this.mode !== 'explore') this.drawProps(time);
    this.drawBear(this.bearX, this.bearY, 0.72, time);
    this.drawHud(time);
    if (this.paused) {
      this.buttons = [];
      this.drawPause();
    }
  }

  private drawScene(time: number): void {
    ctx.fillStyle = this.level.theme === 'market' ? '#0b1020' : '#111827';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    if (this.level.theme === 'rooftop') {
      const sunrise = this.mode === 'walkout' || this.completedLevels.has(this.levelIndex);
      const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
      if (sunrise) {
        sky.addColorStop(0, '#25345d');
        sky.addColorStop(0.52, '#a34f63');
        sky.addColorStop(1, '#f2a65a');
      } else {
        sky.addColorStop(0, '#070b18');
        sky.addColorStop(0.62, '#111827');
        sky.addColorStop(1, '#171e2d');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      if (sunrise) {
        const glow = ctx.createRadialGradient(1240, 610, 10, 1240, 610, 260);
        glow.addColorStop(0, 'rgba(255,222,128,0.85)');
        glow.addColorStop(1, 'rgba(255,160,80,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(1240, 610, 260, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd977';
        ctx.beginPath();
        ctx.arc(1240, 610, 62, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = sunrise ? '#20202d' : '#0c1220';
      for (let i = 0; i < 12; i++) {
        const x = i * 145 + (i % 2) * 28;
        const h = 85 + ((i * 53) % 110);
        ctx.fillRect(x, 690 - h, 110, h);
      }
      ctx.fillStyle = '#171e2d';
      ctx.fillRect(0, 690, WORLD_W, 210);
      ctx.fillStyle = '#202939';
      for (let x = 0; x < WORLD_W; x += 92) ctx.fillRect(x, 690, 3, 210);
      ctx.fillStyle = '#0b0f18';
      ctx.fillRect(0, 690, WORLD_W, 10);
      return;
    }
    if (this.level.theme === 'market') {
      ctx.fillStyle = '#141b2c';
      ctx.fillRect(0, 690, WORLD_W, 210);
      ctx.fillStyle = '#0a0e19';
      ctx.fillRect(0, 0, WORLD_W, 96);
      ctx.fillStyle = '#273147';
      for (let x = -40; x < WORLD_W; x += 150) {
        ctx.save();
        ctx.translate(x, 92);
        ctx.rotate(-0.12);
        ctx.fillRect(0, 0, 190, 22);
        ctx.restore();
      }
      ctx.fillStyle = '#1d2638';
      ctx.fillRect(0, 96, WORLD_W, 20);
      ctx.fillStyle = '#202939';
      for (let x = 0; x < WORLD_W; x += 92) ctx.fillRect(x, 690, 3, 210);
    } else {
      ctx.fillStyle = '#171e2d';
      ctx.fillRect(0, 700, WORLD_W, 200);
      ctx.fillStyle = '#202939';
      for (let x = 0; x < WORLD_W; x += 92) ctx.fillRect(x, 700, 3, 200);
      ctx.fillStyle = '#0b0f18';
      ctx.fillRect(0, 704, WORLD_W, 8);
      this.drawLanterns(time);
    }
  }

  private drawLanterns(time: number): void {
    const lit = this.mode === 'walkout' || this.score().match >= this.level.winThreshold;
    ctx.strokeStyle = 'rgba(190,200,220,0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(285, 92);
    ctx.quadraticCurveTo(800, 155, 1330, 88);
    ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const x = 350 + i * 112;
      const y = 108 + Math.sin(i * 1.7) * 15;
      const glow = lit ? 0.55 + Math.sin(time / 300 + i) * 0.12 : 0;
      if (lit) {
        const gradient = ctx.createRadialGradient(x, y, 5, x, y, 44);
        gradient.addColorStop(0, `rgba(255,207,100,${glow})`);
        gradient.addColorStop(1, 'rgba(255,207,100,0)');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x, y, 44, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = lit ? '#ffd984' : '#6d6370';
      ctx.beginPath();
      ctx.ellipse(x, y, 15, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#302b35';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  private drawWall(): void {
    const wall = this.level.wall;
    if (this.level.wallSegments) {
      for (const segment of this.level.wallSegments) {
        ctx.fillStyle = '#252d3b';
        ctx.fillRect(segment.x - 12, segment.y - 12, segment.w + 24, segment.h + 24);
        ctx.fillStyle = '#414a59';
        ctx.fillRect(segment.x, segment.y, segment.w, segment.h);
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 2;
        for (let y = segment.y + 18; y < segment.y + segment.h; y += 24) {
          ctx.beginPath();
          ctx.moveTo(segment.x, y);
          ctx.lineTo(segment.x + segment.w, y);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#171d29';
      ctx.fillRect(wall.x + wall.w / 2 - 38, wall.y - 10, 76, wall.h + 20);
      return;
    }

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
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (this.level.wallSegments) {
      for (const segment of this.level.wallSegments) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(segment.x, segment.y, segment.w, segment.h);
        ctx.clip();
        ctx.drawImage(this.muralCanvas, wall.x, wall.y, wall.w, wall.h);
        ctx.restore();
      }
    } else {
      ctx.drawImage(this.muralCanvas, wall.x, wall.y, wall.w, wall.h);
    }
    ctx.restore();

    ctx.save();
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 9]);
    for (const zone of this.level.crownZones) {
      ctx.strokeStyle = zone.colour === 'cyan' ? 'rgba(102,224,255,0.38)' : zone.colour === 'magenta' ? 'rgba(255,112,221,0.38)' : 'rgba(232, 238, 244, 0.35)';
      ctx.beginPath();
      zone.points.forEach((p, index) => (index === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(232,238,244,0.28)';
    ctx.font = '18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const stencilLabel = this.level.theme === 'market' ? 'chalk train stencil' : this.level.theme === 'rooftop' ? 'chalk relay stencil' : 'chalk crown stencil';
    ctx.fillText(stencilLabel, wall.x + wall.w / 2, wall.y + wall.h - 18);
    ctx.restore();
  }

  private drawBlockers(): void {
    for (const [index, blocker] of this.level.blockers.entries()) {
      const label = this.level.blockerLabels?.[index] ?? 'shadow';
      const shadow = label.includes('shadow');
      ctx.fillStyle = shadow ? 'rgba(5,8,15,0.58)' : index === 0 ? '#202631' : '#272230';
      ctx.fillRect(blocker.x, blocker.y, blocker.w, blocker.h);
      ctx.strokeStyle = shadow ? 'rgba(30,38,52,0.75)' : '#6b7280';
      ctx.lineWidth = 3;
      ctx.strokeRect(blocker.x, blocker.y, blocker.w, blocker.h);
      ctx.fillStyle = '#7c8698';
      ctx.font = '15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, blocker.x + blocker.w / 2, blocker.y + blocker.h / 2 + 5);
    }
  }

  private drawLevelObjects(time: number): void {
    if (this.level.theme === 'market') this.drawMarketObjects(time);
    if (this.level.theme === 'rooftop') this.drawRooftopObjects(time);
    if (this.level.theme === 'courtyard' && this.mode === 'explore') this.drawKitCrate();
    if (this.mode === 'walkout') this.drawLitPath(time);
  }

  private drawKitCrate(): void {
    const kit = this.level.kitPosition;
    if (!kit) return;
    ctx.fillStyle = '#4a3628';
    this.roundRect(kit.x - 42, kit.y - 30, 84, 55, 8, true);
    ctx.strokeStyle = '#a77b45';
    ctx.lineWidth = 3;
    this.roundRect(kit.x - 42, kit.y - 30, 84, 55, 8, false);
    ctx.fillStyle = '#f7ca45';
    ctx.font = '16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('light kit', kit.x, kit.y + 5);
  }

  private drawMarketObjects(time: number): void {
    ctx.fillStyle = '#273147';
    ctx.fillRect(830, 132, 380, 34);
    ctx.fillStyle = '#55364d';
    for (let x = 830; x < 1210; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 166);
      ctx.lineTo(x + 24, 194);
      ctx.lineTo(x + 48, 166);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#dce8ff';
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('hanging awning', 1020, 154);

    for (const [index, stall] of (this.level.stalls ?? []).entries()) {
      ctx.fillStyle = ['#392b42', '#28394a', '#423227'][index % 3];
      this.roundRect(stall.x, stall.y, stall.w, stall.h, 8, true);
      ctx.fillStyle = ['#744b7f', '#41758c', '#8a6641'][index % 3];
      ctx.fillRect(stall.x - 10, stall.y - 24, stall.w + 20, 42);
      ctx.fillStyle = '#151b29';
      ctx.fillRect(stall.x, stall.y + 66, stall.w, 12);
      ctx.strokeStyle = '#66738b';
      ctx.lineWidth = 2;
      ctx.strokeRect(stall.x, stall.y, stall.w, stall.h);
    }

    this.drawPropSpots();

    if (this.level.highShelf) {
      const shelf = this.level.highShelf;
      ctx.strokeStyle = '#7d6b54';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(shelf.x, shelf.y + shelf.h);
      ctx.lineTo(shelf.x + shelf.w, shelf.y + shelf.h);
      ctx.stroke();
      ctx.fillStyle = '#9aa5b8';
      ctx.font = '15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('high shelf', shelf.x + shelf.w / 2, shelf.y + shelf.h + 22);
    }

    if (this.cart) {
      ctx.fillStyle = '#7c5b2f';
      this.roundRect(this.cart.x, this.cart.y, this.cart.w, this.cart.h - 16, 7, true);
      ctx.strokeStyle = '#d5a84f';
      ctx.lineWidth = 4;
      this.roundRect(this.cart.x, this.cart.y, this.cart.w, this.cart.h - 16, 7, false);
      ctx.strokeStyle = '#c6d0df';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(this.cart.x + 8, this.cart.y + 8);
      ctx.lineTo(this.cart.x - 24, this.cart.y - 24);
      ctx.stroke();
      ctx.fillStyle = '#171d29';
      ctx.beginPath();
      ctx.arc(this.cart.x + 20, this.cart.y + this.cart.h - 8, 11, 0, Math.PI * 2);
      ctx.arc(this.cart.x + this.cart.w - 20, this.cart.y + this.cart.h - 8, 11, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.level.generator) this.drawGenerator(time, this.level.generator.pos);
    if ((this.mode === 'walkout' || this.completedLevels.has(this.levelIndex)) && this.level.theme === 'market') this.drawStringLights(time);
  }

  private drawPropSpots(): void {
    for (const spot of this.level.propSpots ?? []) {
      if (this.inventory.has(spot.id)) continue;
      const unlocked = isPropUnlocked(spot, this.completedZones);
      this.drawPickup(
        spot.pos,
        spot.kind,
        unlocked ? spot.label : 'locked until relay',
        unlocked ? (spot.high ? '#f7ca45' : '#dce8ff') : '#66738b',
        unlocked
      );
    }
  }

  private drawRooftopObjects(time: number): void {
    const fireEscape = this.level.fireEscape;
    if (fireEscape) {
      ctx.strokeStyle = '#556178';
      ctx.lineWidth = 5;
      for (const platform of fireEscape.platforms) {
        ctx.fillStyle = '#1c2434';
        ctx.fillRect(platform.x, platform.y - 10, platform.w, platform.h);
        ctx.strokeRect(platform.x, platform.y - 10, platform.w, platform.h);
        ctx.strokeStyle = 'rgba(154,165,184,0.55)';
        ctx.lineWidth = 2;
        for (let x = platform.x + 18; x < platform.x + platform.w; x += 38) {
          ctx.beginPath();
          ctx.moveTo(x, platform.y - 10);
          ctx.lineTo(x - 12, platform.y + platform.h - 10);
          ctx.stroke();
        }
        ctx.strokeStyle = '#556178';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(platform.x, platform.y - 58);
        ctx.lineTo(platform.x + platform.w, platform.y - 58);
        ctx.stroke();
        for (let x = platform.x; x <= platform.x + platform.w; x += 70) {
          ctx.beginPath();
          ctx.moveTo(x, platform.y - 58);
          ctx.lineTo(x, platform.y - 8);
          ctx.stroke();
        }
      }
      for (const ladder of fireEscape.ladders) {
        ctx.strokeStyle = '#7b879e';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(ladder.x, ladder.y);
        ctx.lineTo(ladder.x, ladder.y + ladder.h);
        ctx.moveTo(ladder.x + ladder.w, ladder.y);
        ctx.lineTo(ladder.x + ladder.w, ladder.y + ladder.h);
        ctx.stroke();
        ctx.lineWidth = 3;
        for (let y = ladder.y + 12; y < ladder.y + ladder.h; y += 24) {
          ctx.beginPath();
          ctx.moveTo(ladder.x, y);
          ctx.lineTo(ladder.x + ladder.w, y);
          ctx.stroke();
        }
      }
    }

    ctx.fillStyle = '#242b38';
    ctx.beginPath();
    ctx.ellipse(790, 122, 122, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(668, 84, 244, 48);
    ctx.fillStyle = '#111827';
    ctx.fillRect(684, 130, 18, 76);
    ctx.fillRect(878, 130, 18, 76);
    ctx.fillStyle = '#75839a';
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('water tower', 790, 112);

    this.drawRelays(time);
    this.drawPropSpots();
    if (this.mode === 'explore') this.drawKitCrate();
    if (this.level.generator) this.drawGenerator(time, this.level.generator.pos);
  }

  private drawRelays(time: number): void {
    for (const relay of this.level.relays ?? []) {
      const powered = this.completedZones.has(relay.zoneId);
      const colour = this.colourForBits(bitForColour(relay.colour));
      const unlocks = propsUnlockedByZone(this.level, relay.zoneId);
      for (const spot of unlocks) {
        ctx.strokeStyle = powered ? colour : 'rgba(90,104,128,0.55)';
        ctx.lineWidth = powered ? 5 : 2;
        ctx.setLineDash(powered ? [] : [8, 10]);
        ctx.beginPath();
        ctx.moveTo(relay.pos.x, relay.pos.y + 30);
        ctx.quadraticCurveTo((relay.pos.x + spot.pos.x) / 2, Math.max(relay.pos.y, spot.pos.y) + 80, spot.pos.x, spot.pos.y - 28);
        ctx.stroke();
        ctx.setLineDash([]);
        if (powered) {
          const pulse = 0.45 + Math.sin(time / 140) * 0.2;
          ctx.strokeStyle = `rgba(255,255,255,${pulse})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(relay.pos.x, relay.pos.y + 30);
          ctx.quadraticCurveTo((relay.pos.x + spot.pos.x) / 2, Math.max(relay.pos.y, spot.pos.y) + 80, spot.pos.x, spot.pos.y - 28);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = powered ? colour : 'rgba(151,164,190,0.58)';
      ctx.lineWidth = powered ? 5 : 3;
      ctx.beginPath();
      ctx.arc(relay.pos.x, relay.pos.y, powered ? 24 + Math.sin(time / 160) * 2 : 21, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = powered ? colour : '#273147';
      ctx.beginPath();
      ctx.arc(relay.pos.x, relay.pos.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = powered ? colour : 'rgba(151,164,190,0.32)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(relay.pos.x - 30, relay.pos.y + 30);
      ctx.lineTo(relay.pos.x + 30, relay.pos.y + 30);
      ctx.moveTo(relay.pos.x, relay.pos.y + 21);
      ctx.lineTo(relay.pos.x, relay.pos.y + 30);
      ctx.stroke();
      ctx.fillStyle = powered ? colour : '#8f9bb2';
      ctx.font = '14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      if (powered) ctx.fillText('relay on', relay.pos.x, relay.pos.y + 52);
      else if (unlocks.length > 0) ctx.fillText('cable dark', relay.pos.x, relay.pos.y + 52);
    }
  }

  private drawPickup(pos: Vec, kind: string, label: string, colour: string, unlocked = true): void {
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.globalAlpha = unlocked ? 1 : 0.45;
    if (kind === 'light') {
      ctx.fillStyle = label.includes('cyan') ? '#45d8f5' : label.includes('gold') ? '#f7ca45' : '#f35fd0';
      this.roundRect(-15, -28, 34, 30, 7, true);
      ctx.strokeStyle = '#dce8ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-18, 28);
      ctx.moveTo(0, 0);
      ctx.lineTo(18, 28);
      ctx.stroke();
    } else if (kind === 'mirror') {
      ctx.strokeStyle = '#a9d8ff';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(-26, 18);
      ctx.lineTo(26, -18);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#293143';
      this.roundRect(-28, -22, 56, 44, 6, true);
      ctx.strokeStyle = '#f7ca45';
      ctx.lineWidth = 3;
      this.roundRect(-28, -22, 56, 44, 6, false);
      ctx.fillStyle = '#f7ca45';
      ctx.fillRect(-16, -7, 32, 14);
    }
    ctx.fillStyle = colour;
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`E — ${label}`, 0, 48);
    ctx.restore();
  }

  private drawGenerator(time: number, pos: Vec): void {
    ctx.fillStyle = '#333d4f';
    this.roundRect(pos.x - 48, pos.y - 45, 96, 70, 9, true);
    ctx.strokeStyle = '#8995aa';
    ctx.lineWidth = 3;
    this.roundRect(pos.x - 48, pos.y - 45, 96, 70, 9, false);
    ctx.strokeStyle = '#d6deed';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pos.x + 42, pos.y - 26);
    ctx.lineTo(pos.x + 72, pos.y - 48);
    ctx.stroke();
    const running = this.fuel > 0;
    const flicker = running ? 0.72 + Math.sin(time / 72) * 0.18 : 0.12;
    ctx.fillStyle = `rgba(255,218,100,${flicker})`;
    ctx.beginPath();
    ctx.arc(pos.x - 22, pos.y - 18, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dce8ff';
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('E — pull-start', pos.x, pos.y + 48);
  }

  private drawStringLights(time: number): void {
    ctx.strokeStyle = 'rgba(247,202,69,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(385, 660);
    ctx.quadraticCurveTo(800, 720, 1220, 660);
    ctx.stroke();
    for (let i = 0; i < 13; i++) {
      const x = 410 + i * 64;
      const y = 665 + Math.sin(i / 12 * Math.PI) * 34;
      ctx.fillStyle = `rgba(255,216,118,${0.65 + Math.sin(time / 180 + i) * 0.2})`;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawLitPath(time: number): void {
    ctx.strokeStyle = 'rgba(247,202,69,0.7)';
    ctx.lineWidth = 7;
    ctx.setLineDash([8, 18]);
    ctx.lineDashOffset = -time / 35;
    ctx.beginPath();
    ctx.moveTo(this.bearX - 20, 842);
    ctx.lineTo(this.level.exitX ?? 1460, 842);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawBeam(): void {
    const anyActive = this.beamOn && this.lightsPowered();
    const preview = this.mode === 'setup' && (this.selected !== null || this.dragMode !== null);
    if (!anyActive && !preview) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const { light, trace } of this.beamTraces) {
      const active = anyActive && this.activeGels.has(light.colour ?? 'gold');
      if (!active && !preview) continue;
      const rgba = this.beamColour(light, active);
      for (const path of trace.paths) {
        if (path.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(path[0].x, path[0].y);
        for (let i = 1; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y);
        ctx.strokeStyle = rgba.wide;
        ctx.lineWidth = active ? 18 : 12;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.strokeStyle = rgba.core;
        ctx.lineWidth = active ? 5 : 3;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private beamColour(light: LightProp, active: boolean): { wide: string; core: string } {
    if (light.colour === 'magenta') {
      return active ? { wide: 'rgba(255,70,215,0.18)', core: 'rgba(255,160,232,0.36)' } : { wide: 'rgba(255,110,220,0.075)', core: 'rgba(255,170,230,0.16)' };
    }
    if (light.colour === 'cyan') {
      return active ? { wide: 'rgba(54,214,255,0.18)', core: 'rgba(150,235,255,0.36)' } : { wide: 'rgba(95,215,255,0.075)', core: 'rgba(170,235,255,0.16)' };
    }
    return active ? { wide: 'rgba(255,232,140,0.18)', core: 'rgba(255,250,205,0.34)' } : { wide: 'rgba(178,210,255,0.075)', core: 'rgba(205,225,255,0.16)' };
  }

  private drawProps(time: number): void {
    const pulse = 1 + Math.sin(time / 180) * 0.08;
    for (const [index, light] of this.lights.entries()) {
      if (!light.placed) continue;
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
      const gelActive = this.beamOn && this.activeGels.has(light.colour ?? 'gold');
      ctx.fillStyle = gelActive ? this.colourForBits(bitForColour(light.colour)) : '#6f7887';
      this.roundRect(-10, -20, 48, 40, 8, true);
      ctx.fillStyle = gelActive ? '#fff2aa' : '#a8b0bd';
      ctx.fillRect(28, -13, 14, 26);
      ctx.restore();

      const lightHandle = this.lightHandle(light);
      ctx.fillStyle = this.selected?.type === 'light' && this.selected.index === index ? '#f7ca45' : '#aeb9cf';
      ctx.beginPath();
      ctx.arc(lightHandle.x, lightHandle.y, 13 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 3;
      ctx.stroke();

      const gelKey = (light.colour ?? 'gold') === 'gold' ? '1' : (light.colour ?? 'gold') === 'magenta' ? '2' : '3';
      ctx.fillStyle = gelActive ? '#fff2aa' : '#dce8ff';
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(gelKey, light.pos.x + 14, light.pos.y + 5);
    }

    if (!this.mirror.placed) return;
    const [a, b] = mirrorEnds(this.mirror);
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
    ctx.fillStyle = this.selected?.type === 'mirror' ? '#f7ca45' : '#aeb9cf';
    ctx.beginPath();
    ctx.arc(mirrorHandle.x, mirrorHandle.y, 13 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  private drawBear(x: number, y: number, scale: number, time: number): void {
    const bob = this.bearMoving ? Math.sin(time / 85) * 4 : Math.sin(time / 230) * 2;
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

  private rooftopRelayHud(): string {
    const live = `relays ${this.completedZones.size}/${this.level.crownZones.length}`;
    const nextZone = this.level.crownZones.find((zone) => !this.completedZones.has(zone.id));
    if (!nextZone) return `${live} · circuit live`;
    const unlocks = propsUnlockedByZone(this.level, nextZone.id);
    if (unlocks.length === 0) return `${live} · mirror bounce`;
    return `${live} · cable to ${unlocks[0].label.replace(' work', '')}`;
  }

  private rooftopObjective(): string {
    const nextZone = this.level.crownZones.find((zone) => !this.completedZones.has(zone.id));
    if (!nextZone) return 'All relays live — the circuit is complete';
    const unlocks = propsUnlockedByZone(this.level, nextZone.id).filter((spot) => !this.inventory.has(spot.id));
    if (unlocks.length === 0) return 'Bounce the last beam to power the final relay';
    const names = unlocks.map((spot) => spot.label.replace(' work light', '')).join(' + ');
    return `Power this relay to light the cable and unlock the ${names}`;
  }

  private drawHud(time: number): void {
    const score = this.score();
    ctx.fillStyle = 'rgba(6, 10, 18, 0.78)';
    ctx.fillRect(0, 0, WORLD_W, 76);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f7ca45';
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.fillText(this.level.name.toUpperCase(), 28, 33);
    ctx.fillStyle = '#aeb9cf';
    ctx.font = '17px system-ui, sans-serif';
    const objective = this.level.theme === 'market'
      ? 'Find the kit props, shape the gelled beams and match the train'
      : this.level.theme === 'rooftop'
        ? this.rooftopObjective()
        : 'Open the kit, place light + mirror, then develop the hidden crown';
    ctx.fillText(objective, 28, 59);

    ctx.textAlign = 'right';
    const displayMatch = this.level.theme === 'rooftop'
      ? zoneProgresses(this.developed, this.masks, this.level).reduce((sum, progress) => sum + progress.match, 0) / this.level.crownZones.length
      : score.match;
    const target = this.level.zoneWinThreshold ?? this.level.winThreshold;
    ctx.fillStyle = displayMatch >= target ? '#8dffb0' : '#edf2ff';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText(`${displayMatch.toFixed(1)}%`, 1015, 35);
    ctx.fillStyle = '#8f9bb2';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(
      this.level.theme === 'rooftop'
        ? this.rooftopRelayHud()
        : `target ${target}%`,
      1015,
      59
    );

    if (this.level.generator) this.drawFuelGauge(time, 1048, 15);
    const buttonX = this.level.generator ? 1150 : 1130;
    if (this.mode === 'setup') this.drawButton(this.beamOn ? 'Beam on' : 'Develop', buttonX, 14, 128, 44, () => this.toggleBeam(), true);
    if (this.mode !== 'walkout') this.drawButton('Undo Z', buttonX + 140, 14, 96, 44, () => this.undo());
    this.drawButton('Restart', buttonX + 248, 14, 100, 44, () => {
      this.saveSnapshot();
      this.resetLevel();
      this.screen = 'play';
    });
    this.drawButton('Menu', buttonX + 360, 14, 82, 44, () => (this.paused = true));

    ctx.fillStyle = '#75839a';
    ctx.font = '16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const help = this.mode === 'setup'
      ? 'WASD/arrows move • drag props • R rotate • Space all beams • 1 gold • 2 magenta • 3 cyan • Z undo'
      : this.level.theme === 'market'
        ? 'WASD/arrows move • E picks up props, uses the generator and opens shutter setup'
        : this.level.theme === 'rooftop'
          ? 'WASD/arrows move • climb at ladders • E collects unlocked props, uses the generator and opens the kit'
          : 'WASD/arrows move • walk to the light kit • E interacts';
    ctx.fillText(this.mode === 'walkout' ? 'The lit path leads on' : help, WORLD_W / 2, 874);
    if (this.toast) {
      ctx.fillStyle = 'rgba(11, 16, 27, 0.9)';
      this.roundRect(500, 92, 600, 42, 20, true);
      ctx.fillStyle = '#dce8ff';
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText(this.toast, WORLD_W / 2, 120);
    }
  }

  private drawFuelGauge(time: number, x: number, y: number): void {
    if (!this.level.generator) return;
    const width = 92;
    const fraction = clamp(this.fuel / this.level.generator.duration, 0, 1);
    ctx.fillStyle = '#151c2b';
    this.roundRect(x, y, width, 42, 9, true);
    ctx.strokeStyle = '#64718e';
    ctx.lineWidth = 2;
    this.roundRect(x, y, width, 42, 9, false);
    ctx.fillStyle = fraction > 0 ? `rgba(255,218,100,${0.62 + Math.sin(time / 80) * 0.18})` : '#263147';
    ctx.fillRect(x + 8, y + 21, (width - 16) * fraction, 10);
    ctx.fillStyle = '#dce8ff';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('generator', x + width / 2, y + 15);
  }

  private drawPause(): void {
    ctx.fillStyle = 'rgba(3, 5, 9, 0.66)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = 'rgba(13, 19, 31, 0.95)';
    this.roundRect(575, 225, 450, 430, 24, true);
    ctx.strokeStyle = '#64718e';
    ctx.lineWidth = 3;
    this.roundRect(575, 225, 450, 430, 24, false);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#edf2ff';
    ctx.font = '800 38px system-ui, sans-serif';
    ctx.fillText('Paused', WORLD_W / 2, 300);
    this.drawButton('Resume', 675, 345, 250, 54, () => (this.paused = false), true);
    this.drawButton('Restart', 675, 418, 250, 54, () => {
      this.resetLevel();
      this.screen = 'play';
    });
    this.drawButton('Night map', 675, 491, 250, 54, () => {
      this.resetLevel();
      this.screen = 'map';
    });
    this.drawButton('Back to title', 675, 564, 250, 54, () => {
      this.resetLevel();
      this.screen = 'title';
    });
  }

  private drawSunriseBackdrop(): void {
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, '#25345d');
    sky.addColorStop(0.52, '#a34f63');
    sky.addColorStop(1, '#f2a65a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    const glow = ctx.createRadialGradient(1180, 620, 10, 1180, 620, 340);
    glow.addColorStop(0, 'rgba(255,226,139,0.9)');
    glow.addColorStop(1, 'rgba(255,160,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(1180, 620, 340, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd977';
    ctx.beginPath();
    ctx.arc(1180, 620, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20202d';
    for (let i = 0; i < 20; i++) {
      const x = i * 88 + (i % 3) * 13;
      const h = 130 + ((i * 41) % 150);
      ctx.fillRect(x, 720 - h, 76, h);
    }
    ctx.fillStyle = '#171620';
    ctx.fillRect(0, 720, WORLD_W, 180);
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
    this.roundRect(315, 90, 970, 640, 24, true);
    ctx.strokeStyle = '#64718e';
    ctx.lineWidth = 3;
    this.roundRect(315, 90, 970, 640, 24, false);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f7ca45';
    ctx.font = '800 42px system-ui, sans-serif';
    ctx.fillText(title, WORLD_W / 2, 165);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dbe3f2';
    ctx.font = '20px system-ui, sans-serif';
    lines.forEach((line, index) => this.drawWrappedText(line, 390, 235 + index * 56, 830, 25, 'left'));
  }

  private drawWrappedText(text: string, x: number, y: number, maxWidth: number, lineHeight: number, align: CanvasTextAlign): void {
    const words = text.split(' ');
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
    ctx.textAlign = align;
    lines.forEach((item, index) => ctx.fillText(item, x, y + index * lineHeight));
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
      mode: this.mode,
      level: this.level.id,
      score: this.score(),
      beamOn: this.beamOn,
      activeGels: [...this.activeGels],
      completedZones: [...this.completedZones],
      fps: this.fps,
      startTimestamp: this.startTimestamp,
      lights: this.lights,
      mirror: this.mirror,
      bear: { x: this.bearX, y: this.bearY },
      inventory: [...this.inventory],
      fuel: this.fuel,
      propsUsed: this.placedPropCount(),
      viewport: { scale: this.scale, offsetX: this.offsetX, offsetY: this.offsetY, canvasWidth: canvas.width, canvasHeight: canvas.height }
    };
  }
}

const game = new AfterglowGame();
(window as unknown as { __afterglow: AfterglowGame }).__afterglow = game;
