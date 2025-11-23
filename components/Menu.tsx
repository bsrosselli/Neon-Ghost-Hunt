
import React from 'react';
import { GameState, WeaponLevels, WeaponType } from '../types';

interface MenuProps {
  gameState: GameState;
  score: number;
  stage: number;
  weaponLevels: WeaponLevels;
  onStart: () => void;
  onPurchase: (item: string, cost: number) => void;
  onNextStage: () => void;
}

const Menu: React.FC<MenuProps> = ({ gameState, score, stage, weaponLevels, onStart, onPurchase, onNextStage }) => {
  
  // --- SHOP UI ---
  if (gameState === 'VICTORY') {
    const shopItems = [
      { id: 'HEAL', name: 'REPAIR SUIT', desc: 'Restore 50 HP', cost: 500, type: 'misc', locked: false },
      { 
        id: 'UPGRADE_PISTOL', 
        name: `PISTOL LV.${weaponLevels.PISTOL + 1}`, 
        desc: 'Increase Damage & Fire Rate', 
        cost: 800 * weaponLevels.PISTOL, 
        type: 'PISTOL',
        locked: false
      },
      { 
        id: 'UNLOCK_MG', 
        name: weaponLevels.MACHINE_GUN === 0 ? 'UNLOCK M.GUN' : `MG LV.${weaponLevels.MACHINE_GUN + 1}`, 
        desc: weaponLevels.MACHINE_GUN === 0 ? 'Rapid fire weapon' : 'Increase Damage', 
        cost: weaponLevels.MACHINE_GUN === 0 ? 2000 : 1500 * weaponLevels.MACHINE_GUN, 
        type: 'MACHINE_GUN',
        locked: false
      },
      { 
        id: 'UNLOCK_LASER', 
        name: weaponLevels.LASER === 0 ? 'UNLOCK LASER' : `LASER LV.${weaponLevels.LASER + 1}`, 
        desc: weaponLevels.LASER === 0 ? 'Piercing beam weapon' : 'Increase Damage', 
        cost: weaponLevels.LASER === 0 ? 4000 : 2500 * weaponLevels.LASER, 
        type: 'LASER',
        locked: false
      },
      { 
        id: 'UNLOCK_BOMB', 
        name: weaponLevels.BOMB === 0 ? 'UNLOCK BOMB' : `BOMB LV.${weaponLevels.BOMB + 1}`, 
        desc: weaponLevels.BOMB === 0 ? 'Area of effect explosion' : 'Increase Radius & Dmg', 
        cost: weaponLevels.BOMB === 0 ? 5000 : 3000 * weaponLevels.BOMB, 
        type: 'BOMB',
        locked: false
      }
    ];

    return (
      <div className="absolute inset-0 flex items-center justify-center bg-black/95 z-20">
        <div className="bg-gray-900/90 p-6 rounded-xl border-2 border-green-400 shadow-[0_0_30px_rgba(74,222,128,0.4)] text-center w-full max-w-4xl mx-4 h-[90vh] flex flex-col overflow-hidden">
          
          {/* Header */}
          <div className="mb-4 border-b border-gray-700 pb-4">
            <h1 className="text-4xl font-bold text-green-400 drop-shadow-[0_0_20px_rgba(74,222,128,0.8)]">
              STAGE {stage} CLEARED
            </h1>
            <p className="text-gray-400 mt-1">PREPARE FOR NEXT WAVE</p>
            <div className="mt-4 text-2xl font-mono text-yellow-400 border border-yellow-600 bg-yellow-900/20 inline-block px-6 py-2 rounded">
              CREDITS: {score}
            </div>
          </div>

          {/* Shop Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 overflow-y-auto flex-1 p-2">
            {shopItems.map((item) => {
                const canAfford = score >= item.cost;
                return (
                    <button
                        key={item.id}
                        disabled={!canAfford}
                        onClick={() => onPurchase(item.id, item.cost)}
                        className={`relative p-4 border-2 rounded flex flex-col items-start justify-between text-left transition-all group
                            ${canAfford 
                                ? 'border-cyan-600 hover:bg-cyan-900/40 hover:border-cyan-400 hover:shadow-[0_0_15px_cyan] cursor-pointer' 
                                : 'border-gray-700 bg-gray-800/50 opacity-50 cursor-not-allowed'
                            }
                        `}
                    >
                        <div>
                            <h3 className={`text-xl font-bold mb-1 ${canAfford ? 'text-white' : 'text-gray-500'}`}>{item.name}</h3>
                            <p className="text-xs text-gray-400 mb-3 h-8">{item.desc}</p>
                        </div>
                        <div className={`w-full text-right font-mono text-lg font-bold ${canAfford ? 'text-yellow-400' : 'text-red-900'}`}>
                            {item.cost} CR
                        </div>
                    </button>
                )
            })}
          </div>

          {/* Footer */}
          <div className="mt-6 pt-4 border-t border-gray-700">
             <button
              onClick={onNextStage}
              className="w-full py-4 bg-green-600 text-white text-2xl font-bold uppercase tracking-widest hover:bg-green-500 hover:shadow-[0_0_20px_rgba(74,222,128,0.6)] transition-all rounded"
            >
              START NEXT WAVE
            </button>
          </div>

        </div>
      </div>
    );
  }

  // --- MAIN MENU / GAME OVER ---
  const title = gameState === 'GAME_WON' ? 'YOU WON!' : (gameState === 'MENU' ? 'NEON HUNT' : 'GAME OVER');
  const titleColor = gameState === 'GAME_WON' ? 'text-yellow-400' : (gameState === 'MENU' ? 'text-cyan-400' : 'text-red-500');

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-20">
      <div className={`bg-black/90 p-10 rounded-xl border-2 ${gameState === 'GAME_WON' ? 'border-yellow-400' : 'border-cyan-400'} shadow-[0_0_30px_rgba(34,211,238,0.4)] text-center max-w-md w-full mx-4 transform transition-all`}>
        <h1 className={`text-4xl md:text-6xl font-bold ${titleColor} mb-6 drop-shadow-[0_0_20px_rgba(255,255,255,0.5)]`}>
          {title}
        </h1>
        
        {(gameState === 'GAMEOVER' || gameState === 'GAME_WON') && (
          <div className="mb-8">
            <p className="text-white text-xl mb-2">FINAL SCORE</p>
            <p className="text-5xl font-bold text-pink-500 drop-shadow-[0_0_15px_rgba(236,72,153,0.8)]">
              {score}
            </p>
            {gameState === 'GAME_WON' && <p className="text-green-400 mt-4 font-bold">MISSION ACCOMPLISHED</p>}
          </div>
        )}

        <button
          onClick={onStart}
          className="group relative px-8 py-4 bg-transparent text-pink-500 border-2 border-pink-500 text-xl font-bold uppercase tracking-wider hover:bg-pink-500 hover:text-white hover:shadow-[0_0_30px_rgba(236,72,153,0.8)] transition-all duration-200 ease-out"
        >
          <span className="relative z-10">
            {gameState === 'MENU' ? 'START MISSION' : 'PLAY AGAIN'}
          </span>
        </button>
        
        <div className="mt-8 text-gray-500 text-sm font-mono">
          [1-4] TO SWITCH WEAPONS
        </div>
      </div>
    </div>
  );
};

export default Menu;
