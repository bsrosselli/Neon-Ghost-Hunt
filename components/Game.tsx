
import React, { useEffect, useRef, useState } from 'react';
import { Ghost, Particle, GHOST_COLORS, ALIEN_COLOR, MONSTER_COLOR, WeaponType, GameState, Boss, BossMine, EnemyType, WeaponLevels } from '../types';
import HUD from './HUD';
import Menu from './Menu';

// --- AUDIO CONTROLLER ---
class AudioController {
  private ctx: AudioContext | null = null;

  init() {
    if (!this.ctx) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private playTone(type: OscillatorType, freqStart: number, freqEnd: number, duration: number, vol: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, t + duration);
    }
    
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + duration);
    
    osc.start(t);
    osc.stop(t + duration);
  }

  playPistol() { this.playTone('square', 800, 100, 0.1, 0.1); }
  playMachineGun() { this.playTone('sawtooth', 400, 200, 0.05, 0.05); }
  playLaser() { this.playTone('sine', 1200, 200, 0.15, 0.1); }
  playBomb() { this.playTone('sawtooth', 100, 10, 0.3, 0.3); }
  playSpawn() { this.playTone('sine', 600, 300, 0.15, 0.05); } 
  playSpawnAlien() { this.playTone('sawtooth', 1000, 1500, 0.1, 0.05); }
  playSpawnMonster() { this.playTone('square', 200, 100, 0.2, 0.1); }
  playWin() { 
      this.playTone('triangle', 400, 800, 0.2, 0.2);
      setTimeout(() => this.playTone('triangle', 800, 1200, 0.4, 0.2), 200);
  }
  playBuy() { this.playTone('sine', 1000, 2000, 0.2, 0.2); }
  playHeal() { this.playTone('sine', 440, 880, 0.2, 0.1); }

  playDamage() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(100, t);
    osc.frequency.linearRampToValueAtTime(50, t + 0.2);
    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.4);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  playMineWarning() { this.playTone('square', 600, 600, 0.05, 0.05); }
  playExplosion() { this.playTone('sawtooth', 50, 10, 0.8, 0.5); }
  playEnemyHit() { this.playTone('square', 200, 50, 0.1, 0.1); }
  playGameOver() { this.playTone('sawtooth', 300, 50, 1.5, 0.2); }
  playTeleport() { this.playTone('sine', 800, 200, 0.3, 0.2); }
}

// --- VISUAL EFFECTS INTERFACES ---
interface VisualEffect {
    type: 'LASER' | 'BOMB' | 'MUZZLE' | 'TRACER' | 'SPAWN_PORTAL';
    x: number;
    y: number;
    ex?: number; // end x for laser/tracer
    ey?: number; // end y for laser/tracer
    life: number;
    maxLife: number;
    color: string;
}

const Game: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  const audioRef = useRef<AudioController>(new AudioController());
  
  // React state for UI
  const [gameState, setGameState] = useState<GameState>('MENU');
  const [score, setScore] = useState(0);
  const [health, setHealth] = useState(100);
  const [stage, setStage] = useState(1);
  const [stageTime, setStageTime] = useState(60);
  const [currentWeapon, setCurrentWeapon] = useState<WeaponType>('PISTOL');
  const [weaponLevels, setWeaponLevels] = useState<WeaponLevels>({ PISTOL: 1, MACHINE_GUN: 0, LASER: 0, BOMB: 0 });

  // Mutable game state
  const ghostsRef = useRef<Ghost[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const effectsRef = useRef<VisualEffect[]>([]);
  const bossMinesRef = useRef<BossMine[]>([]);
  const bossRef = useRef<Boss | null>(null);
  
  const scoreRef = useRef(0);
  const healthRef = useRef(100);
  const stageRef = useRef(1);
  const stageTimerRef = useRef(60); // seconds
  const lastTimeCheckRef = useRef(0);
  
  // Weapon & Upgrades
  const weaponLevelsRef = useRef<WeaponLevels>({ PISTOL: 1, MACHINE_GUN: 0, LASER: 0, BOMB: 0 });
  
  // Mouse & Input State
  const mouseRef = useRef({ x: 0, y: 0, isDown: false });
  const weaponRef = useRef<WeaponType>('PISTOL');
  const lastFireTimeRef = useRef(0);
  const screenShakeRef = useRef(0);
  const lastSpawnTimeRef = useRef(0);

  // Base Stats to be multiplied by level
  const BASE_WEAPON_CONFIG = {
    PISTOL: { cooldown: 200, damage: 80 },
    MACHINE_GUN: { cooldown: 80, damage: 40, spread: 30 },
    LASER: { cooldown: 150, damage: 600, width: 10 }, 
    BOMB: { cooldown: 500, damage: 800, radius: 250 } 
  };

  const spawnEnemy = (canvasWidth: number, canvasHeight: number) => {
    // Boss stage: reduce spawns
    if (stageRef.current === 4 && bossRef.current) return; 

    const rand = Math.random();
    let type: EnemyType = 'GHOST';
    
    // Difficulty: Increase Alien/Monster chance per stage
    const alienChance = 0.2 + (stageRef.current * 0.1);
    const monsterChance = stageRef.current >= 2 ? 0.1 + (stageRef.current * 0.1) : 0;

    if (stageRef.current >= 2 && rand < monsterChance) type = 'MONSTER';
    else if (rand < monsterChance + alienChance) type = 'ALIEN';

    let colorObj;
    // Difficulty: Increase HP per stage (+15% per stage)
    const hpMult = 1 + (stageRef.current * 0.15);
    let hp = 100 * hpMult;
    let speedMult = 1 + (stageRef.current * 0.2); // Difficulty: Faster enemies each stage
    let radius = 25;

    switch (type) {
        case 'ALIEN':
            colorObj = ALIEN_COLOR;
            hp = 60 * hpMult; 
            speedMult *= 1.5; 
            radius = 20;
            audioRef.current.playSpawnAlien();
            break;
        case 'MONSTER':
            colorObj = MONSTER_COLOR;
            hp = 300 * hpMult; 
            speedMult *= 0.6;
            radius = 35;
            audioRef.current.playSpawnMonster();
            break;
        default: // GHOST
            colorObj = GHOST_COLORS[Math.floor(Math.random() * GHOST_COLORS.length)];
            hp = 100 * hpMult;
            radius = Math.random() * 20 + 20;
            audioRef.current.playSpawn();
            break;
    }
    
    // Difficulty: Lifespan decreases as stage increases (faster explosions)
    const maxLife = Math.max(150, 300 - (stageRef.current * 30)); 
    
    const padding = 100;
    const startX = Math.random() * (canvasWidth - padding * 2) + padding;
    const startY = Math.random() * (canvasHeight - padding * 2) + padding;

    effectsRef.current.push({
        type: 'SPAWN_PORTAL',
        x: startX,
        y: startY,
        life: 20,
        maxLife: 20,
        color: colorObj.glow
    });

    const ghost: Ghost = {
      id: Date.now() + Math.random(),
      type: type,
      radius: radius,
      x: startX,
      y: startY,
      initialX: startX, 
      speedY: ((Math.random() * 1.5 + 1.5)) * (Math.random() < 0.5 ? 1 : -1) * speedMult, 
      speedX: ((Math.random() * 3 - 1.5)) * speedMult,
      color: colorObj.fill,
      glowColor: colorObj.glow,
      frame: 0,
      lifespan: maxLife,
      maxLifespan: maxLife,
      hasEntered: true, 
      scale: 0,
      hp: hp,
      maxHp: hp,
      changeDirTimer: 0 
    };
    ghostsRef.current.push(ghost);
  };

  const spawnBoss = (canvasWidth: number) => {
      bossRef.current = {
          x: canvasWidth / 2,
          y: 150,
          radius: 100, 
          maxHp: 30000,
          hp: 30000,
          speedX: 3,
          color: '#FF00FF',
          glowColor: '#ff00de',
          attackTimer: 0,
          frame: 0,
          state: 'WARPING_IN',
          stateTimer: 0,
          scale: 0.1,
          targetScale: 1.2
      };
      
      effectsRef.current.push({
        type: 'SPAWN_PORTAL',
        x: canvasWidth / 2,
        y: 150,
        life: 40,
        maxLife: 40,
        color: '#ff00de'
    });
  };

  const createExplosion = (x: number, y: number, color: string, count = 15) => {
    for (let i = 0; i < count; i++) {
      particlesRef.current.push({
        id: Math.random(),
        x,
        y,
        color,
        velocity: {
          x: (Math.random() - 0.5) * 15,
          y: (Math.random() - 0.5) * 15
        },
        alpha: 1,
        radius: Math.random() * 6
      });
    }
  };

  // --- DRAWING FUNCTIONS ---

  const drawCastle = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      ctx.save();
      ctx.strokeStyle = '#FFFF00'; // Neon Yellow
      ctx.lineWidth = 4;
      ctx.shadowBlur = 20;
      ctx.shadowColor = '#FFFF00';
      const groundY = height - 20;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(width, groundY);
      ctx.rect(width * 0.1, groundY - 100, width * 0.1, 100);
      ctx.rect(width * 0.8, groundY - 100, width * 0.1, 100);
      ctx.rect(width * 0.4, groundY - 180, width * 0.2, 180);
      ctx.stroke();
      ctx.restore();
  };

  const drawAlien = (ctx: CanvasRenderingContext2D, enemy: Ghost) => {
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.scale(enemy.scale, enemy.scale);
      
      ctx.fillStyle = enemy.color;
      ctx.shadowBlur = 20;
      ctx.shadowColor = enemy.glowColor;

      ctx.beginPath();
      ctx.ellipse(0, 0, enemy.radius, enemy.radius * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      
      ctx.fillStyle = '#CCFFCC';
      ctx.beginPath();
      ctx.arc(0, -enemy.radius * 0.3, enemy.radius * 0.4, Math.PI, 0);
      ctx.fill();

      ctx.fillStyle = 'white';
      ctx.shadowBlur = 5;
      for (let i=0; i<3; i++) {
          const ang = (Date.now() / 200) + (i * (Math.PI * 2 / 3));
          const lx = Math.cos(ang) * enemy.radius * 0.8;
          const ly = Math.sin(ang) * enemy.radius * 0.4;
          ctx.beginPath();
          ctx.arc(lx, ly, 3, 0, Math.PI*2);
          ctx.fill();
      }
      ctx.restore();
  };

  const drawMonster = (ctx: CanvasRenderingContext2D, enemy: Ghost) => {
      ctx.save();
      ctx.translate(enemy.x, enemy.y);
      ctx.scale(enemy.scale, enemy.scale);

      const pulse = 1 + Math.sin(enemy.frame * 0.1) * 0.05;
      ctx.scale(pulse, pulse);

      ctx.fillStyle = enemy.color;
      ctx.shadowBlur = 25;
      ctx.shadowColor = enemy.glowColor;

      ctx.beginPath();
      const spikes = 8;
      for (let i = 0; i < spikes * 2; i++) {
        const angle = (i / (spikes * 2)) * Math.PI * 2 + (enemy.frame * 0.02);
        const r = (i % 2 === 0) ? enemy.radius : enemy.radius * 0.6;
        const px = Math.cos(angle) * r;
        const py = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'white';
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.moveTo(-10, -5); ctx.lineTo(-5, 5); ctx.lineTo(-15, 5);
      ctx.moveTo(10, -5); ctx.lineTo(15, 5); ctx.lineTo(5, 5);
      ctx.fill();

      if (enemy.hp < enemy.maxHp) {
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        const hpRatio = enemy.hp / enemy.maxHp;
        ctx.fillRect(-enemy.radius, -enemy.radius + (enemy.radius*2 * hpRatio), enemy.radius*2, enemy.radius*2);
      }

      ctx.restore();
  };

  const drawGhostShape = (
      ctx: CanvasRenderingContext2D, 
      x: number, 
      y: number, 
      radius: number, 
      color: string, 
      glowColor: string, 
      lookXDir: number,
      scale: number = 1
  ) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale); 
    
    ctx.fillStyle = color;
    ctx.shadowBlur = 30;
    ctx.shadowColor = glowColor;

    ctx.beginPath();
    ctx.arc(0, 0, radius, Math.PI, 0, false); 
    ctx.lineTo(radius, radius); 
    
    for (let i = 1; i <= 6; i++) {
      const waveX = radius - (2 * radius / 6) * i;
      const waveY = radius + (i % 2 === 0 ? radius * 0.2 : 0);
      ctx.lineTo(waveX, waveY);
    }
    
    ctx.lineTo(-radius, radius); 
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0; 
    ctx.fillStyle = "white";
    const eyeOffsetX = radius * 0.35;
    const eyeOffsetY = radius * 0.15;
    const eyeSize = radius * 0.25;

    ctx.beginPath();
    ctx.arc(-eyeOffsetX, -eyeOffsetY, eyeSize, 0, Math.PI * 2);
    ctx.arc(eyeOffsetX, -eyeOffsetY, eyeSize, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "blue";
    const lookOffset = (lookXDir > 0) ? (eyeSize * 0.4) : -(eyeSize * 0.4);
    const pupilSize = eyeSize * 0.5;
    
    ctx.beginPath();
    ctx.arc(-eyeOffsetX + lookOffset, -eyeOffsetY, pupilSize, 0, Math.PI * 2);
    ctx.arc(eyeOffsetX + lookOffset, -eyeOffsetY, pupilSize, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.restore();
  };

  const drawBoss = (ctx: CanvasRenderingContext2D, boss: Boss) => {
      if (boss.state === 'HIDDEN') return;

      ctx.save();
      
      const alpha = Math.min(1, boss.scale);
      ctx.globalAlpha = alpha;
      
      const hpPercent = boss.hp / boss.maxHp;
      const barWidth = 400;
      const barY = boss.y - (boss.radius * boss.scale) - 50;
      
      ctx.fillStyle = '#333';
      ctx.fillRect(boss.x - barWidth/2, barY, barWidth, 30);
      
      let barColor = '#FF00FF';
      if (hpPercent < 0.5) barColor = 'red';
      
      ctx.fillStyle = barColor;
      ctx.shadowBlur = 10;
      ctx.shadowColor = barColor;
      ctx.fillRect(boss.x - barWidth/2, barY, barWidth * hpPercent, 30);
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 2;
      ctx.strokeRect(boss.x - barWidth/2, barY, barWidth, 30);
      ctx.shadowBlur = 0;

      let bossColor = boss.color;
      let bossGlow = boss.glowColor;
      
      if (hpPercent < 0.5) {
          bossColor = '#FF0000'; 
          bossGlow = 'red';
      }
      if (hpPercent < 0.2) {
          if (Math.floor(Date.now() / 100) % 2 === 0) {
              bossColor = '#FFFFFF';
              bossGlow = 'white';
          }
      }

      drawGhostShape(ctx, boss.x, boss.y, boss.radius, bossColor, bossGlow, boss.speedX, boss.scale);
      ctx.restore();
  };

  const drawCursor = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
      ctx.save();
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#00FFFF';
      ctx.strokeStyle = '#00FFFF';
      ctx.lineWidth = 2;
      
      ctx.beginPath();
      ctx.arc(x, y, 20, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x - 30, y); ctx.lineTo(x - 10, y);
      ctx.moveTo(x + 10, y); ctx.lineTo(x + 30, y);
      ctx.moveTo(x, y - 30); ctx.lineTo(x, y - 10);
      ctx.moveTo(x, y + 10); ctx.lineTo(x, y + 30);
      ctx.stroke();
      
      ctx.fillStyle = '#FFFFFF';
      ctx.shadowColor = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
  };

  const drawEnemy = (ctx: CanvasRenderingContext2D, enemy: Ghost) => {
    const dangerRatio = enemy.lifespan / enemy.maxLifespan;
    
    let overrideColor = null;
    if (dangerRatio < 0.3) {
        if (Math.floor(Date.now() / 100) % 2 === 0) {
            overrideColor = '#FFFFFF';
        }
    }

    if (enemy.type === 'ALIEN') {
        const temp = {...enemy};
        if (overrideColor) { temp.color = overrideColor; temp.glowColor = 'red'; }
        drawAlien(ctx, temp);
    } else if (enemy.type === 'MONSTER') {
        const temp = {...enemy};
        if (overrideColor) { temp.color = overrideColor; temp.glowColor = 'red'; }
        drawMonster(ctx, temp);
    } else {
        let fillColor = enemy.color;
        let glowColor = enemy.glowColor;
        if (overrideColor) { fillColor = overrideColor; glowColor = 'red'; }
        drawGhostShape(ctx, enemy.x, enemy.y, enemy.radius, fillColor, glowColor, enemy.speedX, enemy.scale);
    }
  };

  const drawEffects = (ctx: CanvasRenderingContext2D) => {
    for (let i = effectsRef.current.length - 1; i >= 0; i--) {
        const fx = effectsRef.current[i];
        ctx.save();
        
        if (fx.type === 'TRACER') {
            ctx.globalAlpha = fx.life / fx.maxLife;
            ctx.beginPath();
            ctx.moveTo(fx.x, fx.y);
            ctx.lineTo(fx.ex!, fx.ey!);
            ctx.strokeStyle = fx.color;
            ctx.lineWidth = 3;
            ctx.shadowBlur = 10;
            ctx.shadowColor = fx.color;
            ctx.lineCap = 'round';
            ctx.stroke();
        } else if (fx.type === 'LASER') {
            const lifeRatio = fx.life / fx.maxLife;
            ctx.globalAlpha = lifeRatio;
            ctx.beginPath();
            ctx.moveTo(fx.x, fx.y);
            ctx.lineTo(fx.ex!, fx.ey!);
            ctx.lineWidth = 20 * lifeRatio;
            ctx.strokeStyle = 'blue';
            ctx.shadowBlur = 20;
            ctx.shadowColor = 'blue';
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(fx.x, fx.y);
            ctx.lineTo(fx.ex!, fx.ey!);
            ctx.lineWidth = 4 * lifeRatio;
            ctx.strokeStyle = 'white';
            ctx.shadowBlur = 0;
            ctx.stroke();
        } else if (fx.type === 'BOMB') {
            ctx.globalAlpha = fx.life / fx.maxLife;
            const radius = 250 * (1 - (fx.life / fx.maxLife));
            ctx.beginPath();
            ctx.arc(fx.x, fx.y, radius, 0, Math.PI * 2);
            ctx.lineWidth = 15;
            ctx.strokeStyle = 'white';
            ctx.shadowBlur = 30;
            ctx.shadowColor = 'orange';
            ctx.stroke();
        } else if (fx.type === 'MUZZLE') {
            ctx.globalAlpha = fx.life / fx.maxLife;
            ctx.fillStyle = fx.color;
            ctx.shadowBlur = 20;
            ctx.shadowColor = fx.color;
            ctx.beginPath();
            ctx.arc(fx.x, fx.y, 15, 0, Math.PI * 2);
            ctx.fill();
        } else if (fx.type === 'SPAWN_PORTAL') {
            const ratio = fx.life / fx.maxLife; 
            ctx.globalAlpha = 0.8;
            ctx.strokeStyle = fx.color;
            ctx.lineWidth = 5 * ratio;
            ctx.shadowColor = fx.color;
            ctx.shadowBlur = 20;
            ctx.beginPath();
            ctx.arc(fx.x, fx.y, 100 * ratio, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 0.5 * ratio;
            ctx.fillStyle = fx.color;
            ctx.fillRect(fx.x - (20 * ratio), fx.y - 150, 40 * ratio, 300);
        }
        ctx.restore();
        fx.life--;
        if (fx.life <= 0) effectsRef.current.splice(i, 1);
    }
  };

  // --- WEAPON LOGIC ---

  const getWeaponDamage = (type: WeaponType) => {
      const level = weaponLevelsRef.current[type];
      // Damage scales 50% per level
      return BASE_WEAPON_CONFIG[type].damage * (1 + (level - 1) * 0.5); 
  };

  const applyDamageToEnemy = (index: number, damage: number) => {
      const enemy = ghostsRef.current[index];
      enemy.hp -= damage;

      if (enemy.hp <= 0) {
          createExplosion(enemy.x, enemy.y, enemy.color);
          
          if (enemy.type === 'ALIEN') {
              healthRef.current = Math.min(100, healthRef.current + 10);
              setHealth(healthRef.current);
              audioRef.current.playHeal();
          }

          ghostsRef.current.splice(index, 1);
          // Reward Score
          scoreRef.current += (enemy.type === 'MONSTER' ? 300 : (enemy.type === 'ALIEN' ? 200 : 100));
      } else {
          createExplosion(enemy.x, enemy.y, 'white', 3);
          audioRef.current.playEnemyHit();
      }
  };

  const fireSingleShot = (mx: number, my: number, width: number, height: number) => {
      if (weaponLevelsRef.current[weaponRef.current] === 0) return; // Locked

      const dmg = getWeaponDamage(weaponRef.current);

      if (weaponRef.current === 'PISTOL' || weaponRef.current === 'MACHINE_GUN') {
          audioRef.current[weaponRef.current === 'PISTOL' ? 'playPistol' : 'playMachineGun']();
          
          const spread = weaponRef.current === 'MACHINE_GUN' ? BASE_WEAPON_CONFIG.MACHINE_GUN.spread : 0;
          const aimX = mx + (Math.random() - 0.5) * spread;
          const aimY = my + (Math.random() - 0.5) * spread;
          const startX = width / 2 + (Math.random() - 0.5) * 40;
          const startY = height;
          const color = weaponRef.current === 'PISTOL' ? '#FF00FF' : '#FFFF00';
          
          effectsRef.current.push({
              type: 'TRACER', x: startX, y: startY, ex: aimX, ey: aimY, life: 8, maxLife: 8, color
          });
          effectsRef.current.push({
              type: 'MUZZLE', x: aimX, y: aimY, life: 5, maxLife: 5, color
          });

          // Boss Collision
          if (bossRef.current && stageRef.current === 4) {
              if (bossRef.current.scale > 0.5 && bossRef.current.state === 'VISIBLE') {
                const effectiveRadius = bossRef.current.radius * bossRef.current.scale;
                const dx = aimX - bossRef.current.x;
                const dy = aimY - bossRef.current.y;
                if (Math.abs(dx) < effectiveRadius && Math.abs(dy) < effectiveRadius) {
                    bossRef.current.hp -= dmg;
                    createExplosion(aimX, aimY, 'magenta', 5);
                    return; 
                }
              }
          }

          // Mine Collision
          for (let i = bossMinesRef.current.length - 1; i >= 0; i--) {
             const mine = bossMinesRef.current[i];
             const dist = Math.hypot(aimX - mine.x, aimY - mine.y);
             if (dist < mine.radius + 10) {
                 mine.hp -= dmg;
                 createExplosion(aimX, aimY, 'orange', 3);
                 if (mine.hp <= 0) {
                     bossMinesRef.current.splice(i, 1);
                     scoreRef.current += 500;
                     createExplosion(mine.x, mine.y, 'orange', 20);
                 }
                 return; 
             }
          }

          // Enemy Collision
          for (let i = ghostsRef.current.length - 1; i >= 0; i--) {
              const g = ghostsRef.current[i];
              if (g.scale < 0.5) continue; 
              const dist = Math.hypot(aimX - g.x, aimY - g.y);
              if (dist < g.radius + 10) {
                  applyDamageToEnemy(i, dmg);
                  break;
              }
          }
      } else if (weaponRef.current === 'LASER') {
          audioRef.current.playLaser();
          const startX = width / 2;
          const startY = height;
          const angle = Math.atan2(my - startY, mx - startX);
          const endX = startX + Math.cos(angle) * 2000;
          const endY = startY + Math.sin(angle) * 2000;

          effectsRef.current.push({
              type: 'LASER', x: startX, y: startY, ex: endX, ey: endY, life: 15, maxLife: 15, color: 'cyan'
          });
          
           if (bossRef.current && stageRef.current === 4) {
                if (bossRef.current.scale > 0.5 && bossRef.current.state === 'VISIBLE') {
                    const bossAngle = Math.atan2(bossRef.current.y - startY, bossRef.current.x - startX);
                    if (Math.abs(angle - bossAngle) < 0.15) {
                        bossRef.current.hp -= dmg;
                        createExplosion(bossRef.current.x, bossRef.current.y, 'blue', 10);
                    }
                }
           }

           for (let i = bossMinesRef.current.length - 1; i >= 0; i--) {
              const mine = bossMinesRef.current[i];
              const mineAngle = Math.atan2(mine.y - startY, mine.x - startX);
              if (Math.abs(angle - mineAngle) < 0.05) {
                   mine.hp -= dmg;
                   createExplosion(mine.x, mine.y, 'cyan', 5);
                   if (mine.hp <= 0) {
                       bossMinesRef.current.splice(i, 1);
                       scoreRef.current += 500;
                       createExplosion(mine.x, mine.y, 'orange', 20);
                   }
              }
           }

          for (let i = ghostsRef.current.length - 1; i >= 0; i--) {
             const g = ghostsRef.current[i];
             if (g.scale < 0.5) continue;

             const dx = endX - startX;
             const dy = endY - startY;
             const t = ((g.x - startX) * dx + (g.y - startY) * dy) / (dx * dx + dy * dy);
             const closestX = startX + t * dx;
             const closestY = startY + t * dy;
             const dist = Math.hypot(g.x - closestX, g.y - closestY);

             if (dist < g.radius + 20 && t >= 0 && t <= 1) {
                 applyDamageToEnemy(i, dmg);
             }
          }
      } else if (weaponRef.current === 'BOMB') {
          audioRef.current.playBomb();
          effectsRef.current.push({
              type: 'BOMB', x: mx, y: my, life: 30, maxLife: 30, color: 'white'
          });
          const radius = BASE_WEAPON_CONFIG.BOMB.radius;

          if (bossRef.current && stageRef.current === 4) {
              if (bossRef.current.scale > 0.3) {
                const dist = Math.hypot(mx - bossRef.current.x, my - bossRef.current.y);
                if (dist < radius) {
                    bossRef.current.hp -= dmg;
                }
              }
          }
          
          for (let i = bossMinesRef.current.length - 1; i >= 0; i--) {
              const mine = bossMinesRef.current[i];
              const dist = Math.hypot(mx - mine.x, my - mine.y);
              if (dist < radius) {
                  mine.hp -= dmg;
                  if(mine.hp <= 0) {
                     bossMinesRef.current.splice(i, 1);
                     scoreRef.current += 500;
                     createExplosion(mine.x, mine.y, 'orange', 20);
                  }
              }
          }

          for (let i = ghostsRef.current.length - 1; i >= 0; i--) {
              const g = ghostsRef.current[i];
              if (g.scale < 0.5) continue;
              const dist = Math.hypot(mx - g.x, my - g.y);
              if (dist < radius) {
                  applyDamageToEnemy(i, dmg);
              }
          }
          screenShakeRef.current = 20;
      }
  };

  const fireWeapon = (timestamp: number, width: number, height: number) => {
      if (weaponLevelsRef.current[weaponRef.current] === 0) return;

      // Reduce cooldown by level slightly (10% per level)
      const baseCooldown = BASE_WEAPON_CONFIG[weaponRef.current].cooldown;
      const level = weaponLevelsRef.current[weaponRef.current];
      const cooldown = Math.max(50, baseCooldown * (1 - (level - 1) * 0.1));

      if (timestamp - lastFireTimeRef.current < cooldown) return;
      lastFireTimeRef.current = timestamp;

      const mx = mouseRef.current.x;
      const my = mouseRef.current.y;

      fireSingleShot(mx, my, width, height);
  };

  const handleRightClick = (e: MouseEvent) => {
      e.preventDefault();
      const weapons: WeaponType[] = ['PISTOL', 'MACHINE_GUN', 'LASER', 'BOMB'];
      let idx = weapons.indexOf(weaponRef.current);
      
      // Cycle until we find an unlocked weapon
      for(let i=0; i<4; i++) {
        idx = (idx + 1) % weapons.length;
        const next = weapons[idx];
        if (weaponLevelsRef.current[next] > 0) {
            weaponRef.current = next;
            setCurrentWeapon(next);
            break;
        }
      }
  };

  const handlePurchase = (item: string, cost: number) => {
      if (scoreRef.current < cost) return;
      
      scoreRef.current -= cost;
      setScore(scoreRef.current);
      audioRef.current.playBuy();

      if (item === 'HEAL') {
          healthRef.current = Math.min(100, healthRef.current + 50);
          setHealth(healthRef.current);
      } else if (item === 'UPGRADE_PISTOL') {
          weaponLevelsRef.current.PISTOL++;
      } else if (item === 'UNLOCK_MG') {
          weaponLevelsRef.current.MACHINE_GUN++;
      } else if (item === 'UNLOCK_LASER') {
          weaponLevelsRef.current.LASER++;
      } else if (item === 'UNLOCK_BOMB') {
          weaponLevelsRef.current.BOMB++;
      }
      setWeaponLevels({...weaponLevelsRef.current});
  };

  // --- GAME LOOP ---
  const update = (timestamp: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (timestamp - lastTimeCheckRef.current > 1000 && stageRef.current < 4) {
        stageTimerRef.current -= 1;
        setStageTime(stageTimerRef.current);
        lastTimeCheckRef.current = timestamp;

        if (stageTimerRef.current <= 0) {
            setGameState('VICTORY');
            audioRef.current.playWin();
            ctx.restore();
            return; 
        }
    }

    let shakeX = 0, shakeY = 0;
    if (screenShakeRef.current > 0) {
        shakeX = (Math.random() - 0.5) * screenShakeRef.current;
        shakeY = (Math.random() - 0.5) * screenShakeRef.current;
        screenShakeRef.current *= 0.9;
        if (screenShakeRef.current < 1) screenShakeRef.current = 0;
    }

    ctx.save();
    ctx.translate(shakeX, shakeY);

    ctx.fillStyle = 'rgba(5, 5, 5, 0.3)';
    ctx.fillRect(-shakeX, -shakeY, canvas.width + Math.abs(shakeX)*2, canvas.height + Math.abs(shakeY)*2);

    if (stageRef.current === 2) {
        drawCastle(ctx, canvas.width, canvas.height);
    }

    if (stageRef.current === 4) {
        if (!bossRef.current) spawnBoss(canvas.width);
        
        const boss = bossRef.current!;

        if (boss.state === 'VISIBLE') {
            boss.x += boss.speedX;
            if (boss.x < boss.radius * boss.scale || boss.x > canvas.width - boss.radius * boss.scale) boss.speedX *= -1;
            boss.frame++;

            boss.attackTimer++;
            if (boss.attackTimer > 120) {
                const numMines = Math.floor(Math.random() * 2) + 1;
                for(let i=0; i<numMines; i++) {
                    bossMinesRef.current.push({
                        id: Math.random(),
                        x: boss.x, 
                        y: boss.y + (boss.radius * boss.scale),
                        radius: 30,
                        hp: 300, 
                        maxHp: 300,
                        timer: 250, 
                        maxTimer: 250,
                        color: 'orange',
                        vx: (Math.random() - 0.5) * 6,
                        vy: Math.random() * 3 + 1
                    });
                }
                boss.attackTimer = 0;
                audioRef.current.playMineWarning();
            }

            boss.stateTimer--;
            if (boss.stateTimer <= 0) {
                boss.state = 'WARPING_OUT';
                audioRef.current.playTeleport();
            }

        } else if (boss.state === 'WARPING_OUT') {
            boss.scale -= 0.05;
            if (boss.scale <= 0) {
                boss.scale = 0;
                boss.state = 'HIDDEN';
                boss.stateTimer = 30;
            }
        } else if (boss.state === 'HIDDEN') {
            boss.stateTimer--;
            if (boss.stateTimer <= 0) {
                const padding = 150;
                boss.x = Math.random() * (canvas.width - padding * 2) + padding;
                boss.y = Math.random() * (canvas.height / 2) + 100;
                boss.targetScale = 0.8 + Math.random() * 0.7; 
                effectsRef.current.push({
                    type: 'SPAWN_PORTAL',
                    x: boss.x,
                    y: boss.y,
                    life: 40,
                    maxLife: 40,
                    color: boss.glowColor
                });
                audioRef.current.playTeleport();
                boss.state = 'WARPING_IN';
            }
        } else if (boss.state === 'WARPING_IN') {
            boss.scale += 0.05;
            if (boss.scale >= boss.targetScale) {
                boss.scale = boss.targetScale;
                boss.state = 'VISIBLE';
                boss.stateTimer = 300 + Math.random() * 200; 
            }
        }

        if (boss.hp <= 0) {
            setGameState('GAME_WON');
            audioRef.current.playWin();
            createExplosion(boss.x, boss.y, 'magenta', 100);
            ctx.restore();
            return;
        }
        
        drawBoss(ctx, boss);
    }

    for (let i = bossMinesRef.current.length - 1; i >= 0; i--) {
        const m = bossMinesRef.current[i];
        m.timer--;
        
        m.x += m.vx;
        m.y += m.vy;

        if (m.x < m.radius || m.x > canvas.width - m.radius) m.vx *= -1;
        if (m.y > canvas.height - m.radius) {
             m.vy *= -1;
             m.y = canvas.height - m.radius;
        }
        if (m.y < m.radius) m.vy *= -1;

        ctx.save();
        const pulse = 1 + Math.sin(Date.now() / 50) * 0.1;
        ctx.translate(m.x, m.y);
        ctx.scale(pulse, pulse);
        
        ctx.fillStyle = m.color;
        ctx.shadowBlur = 20;
        ctx.shadowColor = 'red';
        ctx.beginPath();
        ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
        ctx.fill();
        
        const timerRatio = m.timer / m.maxTimer;
        ctx.strokeStyle = 'white';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius + 10, -Math.PI/2, (Math.PI * 2 * timerRatio) - Math.PI/2);
        ctx.stroke();

        ctx.fillStyle = 'white';
        ctx.font = 'bold 12px Courier';
        ctx.textAlign = 'center';
        ctx.fillText("SHOOT!", 0, 5);

        ctx.restore();

        if (m.timer <= 0) {
            createExplosion(m.x, m.y, 'red', 50);
            audioRef.current.playExplosion();
            screenShakeRef.current = 40;
            healthRef.current -= 30; 
            setHealth(healthRef.current);
            bossMinesRef.current.splice(i, 1);
            
            if (healthRef.current <= 0) {
                setGameState('GAMEOVER');
                audioRef.current.playGameOver();
                ctx.restore();
                return;
            }
        }
    }

    // Difficulty: Spawn rate increases significantly each stage
    const spawnRate = Math.max(400, 1000 - ((stageRef.current - 1) * 150)); 
    
    if (timestamp - lastSpawnTimeRef.current > spawnRate) {
      spawnEnemy(canvas.width, canvas.height);
      lastSpawnTimeRef.current = timestamp;
    }

    if (mouseRef.current.isDown) {
        fireWeapon(timestamp, canvas.width, canvas.height);
    }

    if (Math.random() < 0.1) {
        setScore(scoreRef.current);
        setHealth(healthRef.current);
    }

    // --- ENEMIES LOOP ---
    for (let i = ghostsRef.current.length - 1; i >= 0; i--) {
      const enemy = ghostsRef.current[i];
      
      if (enemy.scale < 1) {
          enemy.scale += 0.1;
          if (enemy.scale > 1) enemy.scale = 1;
      }

      enemy.frame++;
      enemy.lifespan--;

      if (enemy.type === 'ALIEN') {
          enemy.changeDirTimer = (enemy.changeDirTimer || 0) + 1;
          // Aliens more erratic in later stages
          if (enemy.changeDirTimer > (30 - (stageRef.current * 2))) {
             if (Math.random() < 0.3) {
                 enemy.speedX = (Math.random() * 6 - 3) * 1.5;
                 enemy.speedY = (Math.random() * 6 - 3) * 1.5;
             }
             enemy.changeDirTimer = 0;
          }
          enemy.x += enemy.speedX;
          enemy.y += enemy.speedY;
      } else if (enemy.type === 'MONSTER') {
          enemy.x += enemy.speedX;
          enemy.y += Math.abs(enemy.speedY); 
      } else {
          if (stageRef.current === 3) {
              enemy.y -= enemy.speedY * 0.5; 
              enemy.x = (enemy.initialX || 0) + Math.sin(enemy.frame * 0.05) * 100;
          } else {
              enemy.x += enemy.speedX;
              enemy.y -= enemy.speedY;
          }
      }

      if (enemy.lifespan <= 0) {
          createExplosion(enemy.x, enemy.y, 'red', 30);
          ghostsRef.current.splice(i, 1);
          healthRef.current -= 20;
          audioRef.current.playDamage();
          screenShakeRef.current = 30;
          setHealth(healthRef.current);
          if (healthRef.current <= 0) {
            setGameState('GAMEOVER');
            audioRef.current.playGameOver();
            ctx.restore();
            return;
          }
          continue;
      }

      if (enemy.x < enemy.radius || enemy.x > canvas.width - enemy.radius) {
        enemy.speedX *= -1;
      }
      if (enemy.y < enemy.radius) {
          enemy.speedY *= -1;
          enemy.y = enemy.radius;
      } else if (enemy.y > canvas.height - enemy.radius) {
          enemy.speedY *= -1;
          enemy.y = canvas.height - enemy.radius;
      }

      drawEnemy(ctx, enemy);
    }

    drawEffects(ctx);

    for (let i = particlesRef.current.length - 1; i >= 0; i--) {
      const p = particlesRef.current[i];
      p.x += p.velocity.x;
      p.y += p.velocity.y;
      p.alpha -= 0.02;
      if (p.alpha <= 0) {
        particlesRef.current.splice(i, 1);
      } else {
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawCursor(ctx, mouseRef.current.x, mouseRef.current.y);
    ctx.restore();
    requestRef.current = requestAnimationFrame(update);
  };

  const startGame = () => {
    audioRef.current.init();
    ghostsRef.current = [];
    particlesRef.current = [];
    effectsRef.current = [];
    bossMinesRef.current = [];
    bossRef.current = null;
    
    scoreRef.current = 0;
    healthRef.current = 100;
    stageRef.current = 1;
    stageTimerRef.current = 60;
    // Reset Weapons
    weaponLevelsRef.current = { PISTOL: 1, MACHINE_GUN: 0, LASER: 0, BOMB: 0 };
    setWeaponLevels({...weaponLevelsRef.current});
    
    weaponRef.current = 'PISTOL';
    
    setScore(0);
    setHealth(100);
    setStage(1);
    setStageTime(60);
    setCurrentWeapon('PISTOL');
    setGameState('PLAYING');
  };

  const nextStage = () => {
      stageRef.current += 1;
      stageTimerRef.current = 60;
      ghostsRef.current = [];
      particlesRef.current = [];
      effectsRef.current = [];
      
      setStage(stageRef.current);
      setStageTime(60);
      setGameState('PLAYING');
  };

  useEffect(() => {
    if (gameState === 'PLAYING') {
      requestRef.current = requestAnimationFrame(update);
    } else {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    }
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [gameState]);

  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
        if (gameState !== 'PLAYING') return;
        const setWep = (w: WeaponType) => {
            if (weaponLevelsRef.current[w] > 0) {
                weaponRef.current = w;
                setCurrentWeapon(w);
            }
        };
        if (e.key === '1') setWep('PISTOL');
        if (e.key === '2') setWep('MACHINE_GUN');
        if (e.key === '3') setWep('LASER');
        if (e.key === '4') setWep('BOMB');
    };

    const handleMouseDown = (e: MouseEvent) => {
        if (e.button === 2) { 
            handleRightClick(e);
            return;
        }
        mouseRef.current.isDown = true;
        mouseRef.current.x = e.clientX;
        mouseRef.current.y = e.clientY;
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    const handleMouseUp = () => { mouseRef.current.isDown = false; };
    const handleMouseMove = (e: MouseEvent) => {
        mouseRef.current.x = e.clientX;
        mouseRef.current.y = e.clientY;
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('contextmenu', handleContextMenu);
    
    handleResize();

    return () => {
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('mousedown', handleMouseDown);
        window.removeEventListener('mouseup', handleMouseUp);
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [gameState]);


  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#050505]">
      <canvas
        ref={canvasRef}
        className="block w-full h-full cursor-none"
      />
      
      {gameState === 'PLAYING' && (
        <HUD 
            score={score} 
            health={health} 
            stage={stage}
            time={stageTime}
            currentWeapon={currentWeapon}
            bossActive={stage === 4}
            weaponLevels={weaponLevels}
        />
      )}
      
      {gameState !== 'PLAYING' && (
        <Menu 
          gameState={gameState} 
          score={score} 
          stage={stage}
          weaponLevels={weaponLevels}
          onStart={startGame}
          onPurchase={handlePurchase}
          onNextStage={nextStage}
        />
      )}
    </div>
  );
};

export default Game;
