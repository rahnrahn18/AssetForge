import React, { useState } from 'react';
import { AppMode, ProcessingMode } from './types';
import { AssetExtractor } from './components/AssetExtractor';
import { SpritesheetBuilder } from './components/SpritesheetBuilder';
import { Layers, Upload, ArrowRight, Zap, Box, Cloud, WifiOff, Scissors } from 'lucide-react';

const App: React.FC = () => {
  const [images, setImages] = useState<string[]>([]);
  const [mode, setMode] = useState<AppMode | null>(null);
  const [procMode, setProcMode] = useState<ProcessingMode>(ProcessingMode.ONLINE);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const newImages: string[] = [];
      const promises = Array.from(files).map(file => {
          return new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = (ev) => resolve(ev.target?.result as string);
              reader.readAsDataURL(file as Blob);
          });
      });
      const results = await Promise.all(promises);
      setImages(results);
    }
  };

  const reset = () => {
    setImages([]);
    setMode(null);
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-slate-100 font-sans flex flex-col max-w-md mx-auto shadow-2xl overflow-hidden border-x border-slate-800 relative">
      
      {/* Background Ambience */}
      <div className="absolute top-0 left-0 w-full h-64 bg-emerald-600/10 blur-[100px] pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-full h-64 bg-indigo-600/10 blur-[100px] pointer-events-none" />

      {/* Header */}
      <header className="h-16 flex items-center justify-between px-5 border-b border-white/5 bg-black/40 backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center gap-2.5 cursor-pointer hover:opacity-80 transition-opacity" onClick={reset}>
           <div className="w-8 h-8 bg-gradient-to-br from-emerald-500 to-emerald-700 rounded-lg flex items-center justify-center shadow-lg shadow-emerald-900/50">
              <Zap className="text-white" size={18} fill="currentColor" />
           </div>
           <span className="font-bold text-lg tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
             AssetForge
           </span>
        </div>
        
        {/* Processing Mode Toggle */}
        <button 
          onClick={() => setProcMode(prev => prev === ProcessingMode.ONLINE ? ProcessingMode.OFFLINE : ProcessingMode.ONLINE)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
            procMode === ProcessingMode.ONLINE 
              ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-400' 
              : 'bg-slate-800 border-slate-700 text-slate-400'
          }`}
        >
          {procMode === ProcessingMode.ONLINE ? <Cloud size={12} /> : <WifiOff size={12} />}
          {procMode === ProcessingMode.ONLINE ? 'ONLINE AI' : 'OFFLINE'}
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative overflow-hidden z-10">
        
        {/* State 1: Landing / Upload */}
        {images.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center p-6 space-y-8 animate-in fade-in zoom-in duration-300">
            <div className="text-center space-y-3">
                <h2 className="text-3xl font-extrabold text-white tracking-tight">
                    Forge Game Assets
                </h2>
                <p className="text-slate-400 text-sm max-w-[280px] mx-auto leading-relaxed">
                    Professional tool to analyze, crop, and pack sprites.
                    <br/>
                    <span className="text-emerald-500/80">Gemini Online</span> or <span className="text-indigo-400/80">TensorFlow Offline</span>.
                </p>
            </div>

            <label className="group relative w-full aspect-[4/3] rounded-3xl border-2 border-dashed border-slate-800 hover:border-emerald-500/50 transition-all bg-white/5 flex flex-col items-center justify-center cursor-pointer overflow-hidden backdrop-blur-sm">
                <div className="absolute inset-0 bg-emerald-500/0 group-hover:bg-emerald-500/5 transition-colors"></div>
                <div className="bg-slate-900/80 p-5 rounded-full mb-4 shadow-2xl border border-white/10 group-hover:scale-110 transition-transform duration-300">
                    <Upload className="text-emerald-400" size={32} />
                </div>
                <span className="font-bold text-slate-200 group-hover:text-white transition-colors">Tap to Upload Image</span>
                <span className="text-xs text-slate-500 mt-1">Supports PNG, JPG</span>
                <input type="file" accept="image/*" multiple onChange={handleFileChange} className="hidden" />
            </label>

            <div className="grid grid-cols-2 gap-3 w-full opacity-80">
                <div className="bg-white/5 p-4 rounded-2xl border border-white/5 flex flex-col items-center text-center">
                    <Box className="text-emerald-400 mb-2" size={20} />
                    <h3 className="font-bold text-xs text-slate-200">Smart Extract</h3>
                    <p className="text-[10px] text-slate-500 mt-1">High Precision Cut</p>
                </div>
                <div className="bg-white/5 p-4 rounded-2xl border border-white/5 flex flex-col items-center text-center">
                    <Layers className="text-indigo-400 mb-2" size={20} />
                    <h3 className="font-bold text-xs text-slate-200">Sheet Packer</h3>
                    <p className="text-[10px] text-slate-500 mt-1">Auto-layout spritesheets</p>
                </div>
            </div>
          </div>
        )}

        {/* State 2: Mode Selection */}
        {images.length > 0 && !mode && (
          <div className="flex-1 flex flex-col p-6 space-y-4 animate-in slide-in-from-right duration-300 overflow-y-auto">
             
             {/* Preview Grid */}
             <div className="w-full bg-black/40 rounded-2xl overflow-hidden border border-white/10 p-2 shadow-inner shrink-0">
                 <div className={`grid gap-2 ${images.length === 1 ? 'grid-cols-1' : 'grid-cols-3'}`}>
                    {images.slice(0, 6).map((img, idx) => (
                        <div key={idx} className="aspect-square bg-slate-800/50 rounded-xl overflow-hidden relative border border-white/5">
                             <img src={img} className="w-full h-full object-contain" alt={`preview-${idx}`} />
                        </div>
                    ))}
                    {images.length > 6 && (
                        <div className="aspect-square bg-slate-800 rounded-xl flex items-center justify-center text-xs text-slate-400 font-bold border border-white/5">
                            +{images.length - 6}
                        </div>
                    )}
                 </div>
             </div>
             
             <div className="space-y-4 pb-8">
                 <h3 className="text-sm font-bold text-slate-400 uppercase tracking-widest pl-1">Select Workflow</h3>
                 
                 <button 
                    onClick={() => setMode(AppMode.EXTRACTOR)}
                    disabled={images.length > 1}
                    className="w-full bg-gradient-to-r from-emerald-900/20 to-slate-900 hover:from-emerald-900/40 active:scale-[0.98] disabled:opacity-40 disabled:scale-100 border border-emerald-500/20 p-6 rounded-2xl flex items-center justify-between group transition-all shadow-[0_4px_20px_rgba(16,185,129,0.05)]"
                 >
                     <div className="flex items-center gap-5">
                         <div className="bg-emerald-500/20 p-4 rounded-xl border border-emerald-500/20 shadow-inner">
                            <Box className="text-emerald-400" size={28} />
                         </div>
                         <div className="text-left">
                             <div className="font-bold text-slate-200 text-xl">Batch Extractor</div>
                             <div className="text-sm text-emerald-500/70 mt-1">Smart Cut & Patch</div>
                         </div>
                     </div>
                     <ArrowRight className="text-emerald-800 group-hover:text-emerald-400 transition-colors" size={24} />
                 </button>

                 <button 
                    onClick={() => setMode(AppMode.SPRITESHEET)}
                    className="w-full bg-gradient-to-r from-indigo-900/20 to-slate-900 hover:from-indigo-900/40 active:scale-[0.98] border border-indigo-500/20 p-6 rounded-2xl flex items-center justify-between group transition-all shadow-[0_4px_20px_rgba(99,102,241,0.05)]"
                 >
                     <div className="flex items-center gap-5">
                         <div className="bg-indigo-500/20 p-4 rounded-xl border border-indigo-500/20 shadow-inner">
                            <Scissors className="text-indigo-400" size={28} />
                         </div>
                         <div className="text-left">
                             <div className="font-bold text-slate-200 text-xl">Sheet Packer</div>
                             <div className="text-sm text-indigo-400/70 mt-1">Pack multiple images</div>
                         </div>
                     </div>
                     <ArrowRight className="text-indigo-800 group-hover:text-indigo-400 transition-colors" size={24} />
                 </button>
             </div>
          </div>
        )}

        {/* State 3: Active Tool */}
        {images.length > 0 && mode === AppMode.EXTRACTOR && (
            <AssetExtractor 
                imageSrc={images[0]} 
                onBack={() => setMode(null)} 
                processingMode={procMode}
            />
        )}
        
        {images.length > 0 && mode === AppMode.SPRITESHEET && (
            <SpritesheetBuilder 
                images={images} 
                processingMode={procMode}
            />
        )}

      </main>
    </div>
  );
};

export default App;