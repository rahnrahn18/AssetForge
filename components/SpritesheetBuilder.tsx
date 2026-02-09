import React, { useState, useEffect } from 'react';
import { Grid, Save, RefreshCw, Scissors, Plus, X, Play, Pause, Film, CloudLightning, WifiOff, ArrowLeft } from 'lucide-react';
import { ExportSize, ProcessingMode } from '../types';
import { detectObjectsOffline } from '../services/vision';
import { analyzeImageForObjects, suggestLayout } from '../services/gemini';
import { processCrop, createSpritesheet } from '../services/imageProcessor';

interface SpritesheetBuilderProps {
  images: string[];
  processingMode: ProcessingMode;
}

export const SpritesheetBuilder: React.FC<SpritesheetBuilderProps> = ({ images, processingMode }) => {
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string>("Ready");
  const [sprites, setSprites] = useState<string[]>([]);
  const [columns, setColumns] = useState(4);
  const [resultSheet, setResultSheet] = useState<{url: string, width: number, height: number} | null>(null);

  // Animation State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [fps, setFps] = useState(8);

  useEffect(() => {
    if (images.length > 0 && sprites.length === 0) {
        if (images.length === 1) {
            analyzeAndExtract(images[0]);
        } else {
            setSprites(images);
            // Simple logic for default cols
            setColumns(Math.ceil(Math.sqrt(images.length)));
        }
    }
  }, [images]);

  useEffect(() => {
    if (sprites.length > 0) {
        generateSheet();
    }
  }, [sprites, columns]);

  useEffect(() => {
    let interval: any;
    if (isPlaying && sprites.length > 0) {
        interval = setInterval(() => {
            setCurrentFrame(prev => (prev + 1) % sprites.length);
        }, 1000 / fps);
    }
    return () => clearInterval(interval);
  }, [isPlaying, fps, sprites.length]);

  useEffect(() => {
      setCurrentFrame(0);
      setIsPlaying(false);
  }, [sprites.length]);

  const analyzeAndExtract = async (src: string) => {
    setLoading(true);
    try {
        let boxes;
        if (processingMode === ProcessingMode.ONLINE) {
             setStatus("Analyzing with Gemini...");
             boxes = await analyzeImageForObjects(src);
        } else {
             setStatus("Analyzing Offline...");
             boxes = await detectObjectsOffline(src);
        }
        
        if (boxes.length === 0) {
            setStatus("No sprites found.");
            setSprites([src]);
            setLoading(false);
            return;
        }

        setStatus(`Extracting ${boxes.length} sprites...`);
        const extracted = await Promise.all(boxes.map(box => 
            processCrop(src, box, ExportSize.ORIGINAL, { 
                removeBackground: false, 
                tolerance: 0, 
                targetColor: null, 
                useAI: false,
                smoothEdges: false
            })
        ));

        setSprites(extracted);
        setColumns(Math.ceil(Math.sqrt(extracted.length)));

    } catch (e) {
        console.error(e);
        setStatus("Error processing sprites.");
        setSprites([src]);
    } finally {
        setLoading(false);
    }
  };

  const generateSheet = async () => {
      if (sprites.length === 0) return;
      try {
          const sheet = await createSpritesheet(sprites, columns);
          setResultSheet(sheet);
          setStatus("Spritesheet generated!");
      } catch (e) {
          console.error(e);
      }
  };

  const handleAddMore = async (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
          const promises = Array.from(e.target.files).map(file => {
            return new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onload = (ev) => resolve(ev.target?.result as string);
                reader.readAsDataURL(file as Blob);
            });
          });
          const newImages = await Promise.all(promises);
          setSprites(prev => [...prev, ...newImages]);
      }
  };

  const removeSprite = (index: number) => {
      setSprites(prev => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="flex flex-col h-full p-4 space-y-4 overflow-y-auto">
       <div className="bg-white/5 p-4 rounded-2xl border border-white/5 shadow-sm backdrop-blur-sm">
           <h2 className="text-lg font-bold text-white flex items-center gap-2 mb-1">
               <Scissors className="text-indigo-400" size={20}/>
               Packer Studio
           </h2>
           <div className="flex items-center justify-between">
                <p className="text-xs text-slate-400">
                    {sprites.length} sprites ready.
                </p>
                <div className="flex items-center gap-1">
                    {processingMode === ProcessingMode.ONLINE ? <CloudLightning size={10} className="text-emerald-500"/> : <WifiOff size={10} className="text-slate-500"/>}
                </div>
           </div>
       </div>

       {loading && (
           <div className="flex items-center justify-center p-8 bg-black/20 rounded-xl">
               <RefreshCw className="animate-spin text-indigo-500 mr-2" />
               <span className="text-slate-300 font-medium text-sm">{status}</span>
           </div>
       )}

       {!loading && (
           <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
               
               {/* Animation Preview */}
               {sprites.length > 0 && (
                   <div className="bg-gradient-to-br from-indigo-900/20 to-slate-900/50 p-4 rounded-2xl border border-indigo-500/20 flex flex-col items-center gap-4">
                       <div className="flex items-center justify-between w-full">
                           <div className="flex items-center gap-2 text-indigo-200">
                               <Film size={16} />
                               <span className="text-xs font-bold uppercase tracking-wider">Preview</span>
                           </div>
                           <span className="text-[10px] font-mono text-indigo-300 bg-indigo-500/20 px-2 py-1 rounded border border-indigo-500/30">
                               {fps} FPS
                           </span>
                       </div>

                       <div className="relative w-32 h-32 bg-[url('https://www.transparenttextures.com/patterns/stardust.png')] bg-black/50 rounded-xl border border-white/10 flex items-center justify-center overflow-hidden shadow-2xl">
                           {sprites[currentFrame] && (
                               <img 
                                    src={sprites[currentFrame]} 
                                    className="max-w-full max-h-full object-contain pixelated"
                                    alt="Preview"
                               />
                           )}
                           <div className="absolute bottom-1 right-1 text-[10px] text-white/50 bg-black/50 px-1 rounded">
                               {currentFrame + 1}/{sprites.length}
                           </div>
                       </div>

                       <div className="flex items-center gap-4 w-full px-2">
                           <button 
                               onClick={() => setIsPlaying(!isPlaying)}
                               className="w-10 h-10 flex-shrink-0 flex items-center justify-center bg-indigo-500 text-white rounded-full hover:bg-indigo-400 transition-all shadow-lg shadow-indigo-500/30 active:scale-95"
                           >
                               {isPlaying ? <Pause fill="currentColor" size={16} /> : <Play fill="currentColor" size={16} className="ml-0.5"/>}
                           </button>
                           
                           <div className="flex-1 flex flex-col gap-1">
                               <input 
                                   type="range" 
                                   min="1" 
                                   max="24" 
                                   value={fps} 
                                   onChange={(e) => setFps(parseInt(e.target.value))}
                                   className="w-full accent-indigo-500 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer"
                               />
                           </div>
                       </div>
                   </div>
               )}

               {/* Sprite Management Grid */}
               <div className="bg-slate-900/40 p-3 rounded-2xl border border-white/5">
                   <div className="flex items-center justify-between mb-3 px-1">
                       <span className="text-xs font-bold text-slate-400 uppercase">Input Sprites</span>
                       <label className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1 transition-colors border border-white/5">
                           <Plus size={12}/> Add
                           <input type="file" multiple accept="image/*" className="hidden" onChange={handleAddMore}/>
                       </label>
                   </div>
                   <div className="grid grid-cols-4 gap-2 max-h-40 overflow-y-auto custom-scrollbar p-1">
                       {sprites.map((s, i) => (
                           <div key={i} className={`relative group aspect-square bg-slate-800/80 rounded-lg border transition-all ${currentFrame === i ? 'border-indigo-500 ring-2 ring-indigo-500/20 scale-95' : 'border-white/5'}`}>
                               <img src={s} className="w-full h-full object-contain p-1" alt="sprite"/>
                               <button 
                                onClick={() => removeSprite(i)}
                                className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity z-10 scale-75"
                               >
                                   <X size={12} />
                               </button>
                               <div className="absolute bottom-0 left-0 bg-black/60 text-[8px] text-white px-1 rounded-tr">
                                   {i + 1}
                               </div>
                           </div>
                       ))}
                   </div>
               </div>

               {/* Controls */}
               <div className="bg-slate-900/40 p-4 rounded-2xl border border-white/5 flex items-center justify-between">
                   <div className="flex items-center gap-2">
                       <Grid size={18} className="text-slate-400"/>
                       <span className="text-sm font-medium text-slate-300">Columns</span>
                   </div>
                   <input 
                       type="range" 
                       min="1" 
                       max={Math.max(sprites.length, 1)} 
                       value={columns} 
                       onChange={(e) => setColumns(parseInt(e.target.value))}
                       className="w-32 accent-indigo-500 h-1.5 bg-slate-700 rounded appearance-none"
                   />
               </div>

               {/* Result Sheet Preview */}
               {resultSheet && (
                <>
                    <div className="bg-[url('https://www.transparenttextures.com/patterns/stardust.png')] bg-black/40 rounded-2xl p-4 border border-white/10 flex justify-center overflow-auto max-h-[40vh]">
                        <img 
                                src={resultSheet.url} 
                                alt="Spritesheet" 
                                className="max-w-none shadow-2xl pixelated border border-white/5"
                            />
                    </div>
                    
                    <div className="text-center text-xs text-slate-500 font-mono">
                        {resultSheet.width}px x {resultSheet.height}px
                    </div>

                    <a 
                        href={resultSheet.url}
                        download="packed_spritesheet.png"
                        className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 transition-all active:scale-[0.98]"
                    >
                        <Save size={20} />
                        Save Spritesheet
                    </a>
                </>
               )}
           </div>
       )}
    </div>
  );
};