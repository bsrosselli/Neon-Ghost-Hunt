
export interface Entity {
  x: number;
  y: number;
  color: string;
}

export type EnemyType = 'GHOST' | 'ALIEN' | 'MONSTER';

export interface Ghost extends Entity {
  id: number;
  type: EnemyType; 
  radius: number;
  speedX: number;
  speedY: number;
  glowColor: string;
  frame: number;
  lifespan: number;      
  maxLifespan: number;   
  hasEntered: boolean;   
  scale: number;         
  initialX?: number;
  hp: number;
  maxHp: number;
  changeDirTimer?: number; 
}

export interface Boss extends Entity {
  maxHp: number;
  hp: number;
  radius: number; 
  glowColor: string;
  speedX: number;
  attackTimer: number;
  frame: number;
  state: 'VISIBLE' | 'WARPING_OUT' | 'HIDDEN' | 'WARPING_IN';
  stateTimer: number; 
  scale: number;      
  targetScale: number;
}

export interface BossMine extends Entity {
  id: number;
  radius: number;
  hp: number;
  maxHp: number;
  timer: number;
  maxTimer: number;
  vx: number; 
  vy: number; 
}

export interface EnemyProjectile extends Entity {
  id: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface Particle extends Entity {
  id: number;
  velocity: { x: number; y: number };
  alpha: number;
  radius: number;
}

export type GameState = 'MENU' | 'PLAYING' | 'VICTORY' | 'GAMEOVER' | 'GAME_WON';
export type WeaponType = 'PISTOL' | 'MACHINE_GUN' | 'LASER' | 'BOMB';

// Tracks the level of each weapon. 0 = Locked.
export interface WeaponLevels {
  PISTOL: number;
  MACHINE_GUN: number;
  LASER: number;
  BOMB: number;
}

export interface GameColors {
  fill: string;
  glow: string;
}

export const GHOST_COLORS: GameColors[] = [
  { fill: '#FF0000', glow: 'red' },       // Blinky
  { fill: '#FFB8FF', glow: '#ff00de' },   // Pinky
  { fill: '#00FFFF', glow: 'cyan' },      // Inky
  { fill: '#FFB852', glow: 'orange' }     // Clyde
];

export const ALIEN_COLOR: GameColors = { fill: '#39FF14', glow: '#00FF00' }; // Neon Green
export const MONSTER_COLOR: GameColors = { fill: '#FF4500', glow: '#FF0000' }; // Neon Orange/Red
