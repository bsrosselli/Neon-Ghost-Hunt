
import React from 'react';
import { WeaponType, WeaponLevels } from '../types';

interface HUDProps {
  score: number;
  stage: number;
  time: number;
  health: number;
  currentWeapon: WeaponType;
  weaponLevels: WeaponLevels;
  bossActive: boolean;
}

const HUD: React.FC<HUDProps> = ({ score, stage, time, health, currentWeapon, weaponLevels, bossActive }) => {
  const getWeaponName = (w: WeaponType) => {
    const level = weaponLevels[w];
    const name = w === 'MACHINE_GUN' ? 'MG' : w;
    if (level === 0) return 'LOCKED';
    return `${name} LV.${level}`;
  };

  const isLocked = (w: WeaponType) => weaponLevels[w] === 0;

  return (
    <div className="absolute top-0 left-0 w-full p-5 flex flex-col justify-between pointer-events-none z-10 h-full">
      {/* Top Bar */}
      <div className="flex justify-between items-start w-full">
        <div className="flex flex-col gap-2">
          <div className="text-2xl md:text-3xl font-bold text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.8)] tracking-widest">
            SCORE: <span className="text-cyan-400">{score}</span>
          </div>
          <div className="text-xl font-bold text-yellow-400 tracking-wider flex gap-4">
            <span>STAGE: {stage}</span>
            {!bossActive && (
                 <span className={`${time <= 10 ? 'text-red-500 animate-pulse' : 'text-white'}`}>
                   TIME: {time}s
                 </span>
            )}
            {bossActive && <span className="text-red-600 animate-pulse">BOSS FIGHT</span>}
          </div>
        </div>
        
        <div className="flex flex-col items-end gap-2 w-1/3">
          <div className="text-xl font-bold text-white tracking-widest">HEALTH</div>
          <div className="w-full h-6 bg-gray-800 border-2 border-white rounded relative overflow-hidden">
            <div 
              className={`h-full transition-all duration-300 ${health > 30 ? 'bg-green-500 shadow-[0_0_10px_lime]' : 'bg-red-600 shadow-[0_0_10px_red] animate-pulse'}`}
              style={{ width: `${Math.max(0, health)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Bottom Bar - Weapons */}
      <div className="flex justify-center gap-4 mt-auto pb-5 flex-wrap">
        {(['PISTOL', 'MACHINE_GUN', 'LASER', 'BOMB'] as WeaponType[]).map((w, index) => (
          <div 
            key={w}
            className={`px-4 py-2 border-2 font-bold rounded transition-all duration-200 relative overflow-hidden
              ${isLocked(w) 
                ? 'border-gray-800 text-gray-700 bg-gray-900' 
                : currentWeapon === w 
                  ? 'border-pink-500 bg-pink-500/20 text-white shadow-[0_0_15px_rgba(236,72,153,0.6)] scale-110' 
                  : 'border-gray-600 text-gray-500'
              }`}
          >
            <span className="text-xs absolute top-0 left-1 text-gray-500">{index + 1}</span>
            {getWeaponName(w)}
            {isLocked(w) && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                    🔒
                </div>
            )}
          </div>
        ))}
      </div>
      
      <div className="absolute bottom-20 w-full text-center text-gray-500 text-sm">
        [RIGHT CLICK] or [1-4] to switch weapons
      </div>
    </div>
  );
};

export default HUD;
