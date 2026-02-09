import React, { useState, useRef, useEffect } from 'react';
import { Scan, Layers, Trash2, Sparkles, ArrowLeft, Wand2, Crop, Maximize, Pipette } from 'lucide-react';
import { DetectedObject, ExportSize, ProcessingOptions, ProcessingMode } from '../types';
import { detectObjectsOffline } from '../services/vision';
import { analyzeImageForObjects } from '../services/gemini';
import { processCrop } from '../services/imageProcessor';

interface AssetExtractorProps {
  imageSrc: string | null;
  onBack: () => void;
  processingMode: ProcessingMode;
}

export const AssetExtractor: React.FC<AssetExtractorProps> = ({ imageSrc, onBack, processingMode }) => {
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("");
  const [objects, setObjects] = useState<DetectedObject[]>([]);
  const [exportSize, setExportSize] = useState<ExportSize>(ExportSize.ORIGINAL);
  
  // Options State
  const [options, setOptions] = useState<ProcessingOptions>({
    removeBackground: true, 
    useAI: true,
    tolerance: 40, 
    targetColor: null, // Null means Auto-detect
    smoothEdges: true 
  });

  const [pickingColor, setPickingColor] = useState(false);
  const [processedAssets, setProcessedAssets] = useState<{id: string, url: string}[]>([]);

  const imgRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Helper: Get color from image at coordinates
  const getColorAt = (img: HTMLImageElement, x: number, y: number): string | null => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0);
      const p = ctx.getImageData(x, y, 1, 1).data;
      return "#" + ("000000" + ((p[0] << 16) | (p[1] << 8) | p[2]).toString(16)).slice(-6);
  };

  // Option 1: Full Image (Background Remover)
  const handleFullImage = () => {
    if (!imgRef.current) return;
    
    // 1. Create a Full Box
    setObjects([{
        id: 'full-img',
        box: { ymin: 0, xmin: 0, ymax: 1, xmax: 1, label: 'Full Image' },
        label: 'Image',
        selected: true
    }]);

    // 2. Auto Sample Top-Left Pixel
    const autoColor = getColorAt(imgRef.current, 0, 0);
    
    // 3. Set Options
    setOptions(prev => ({
        ...prev, 
        removeBackground: true,
        targetColor: autoColor // Set immediate feedback
    }));
  };

  // Option 2: Scan for Objects (Auto Crop)
  const handleScan = async () => {
    if (!imageSrc) return;
    setLoading(true);
    setObjects([]);
    
    try {
      let boxes;
      if (processingMode === ProcessingMode.ONLINE) {
        setLoadingText("AI Detecting Sprites...");
        boxes = await analyzeImageForObjects(imageSrc);
      } else {
        setLoadingText("Scanning (Offline)...");
        boxes = await detectObjectsOffline(imageSrc);
      }
      
      // If detection returns nothing
      if (!boxes || boxes.length === 0) {
          alert("No objects detected. Switching to Full Image mode.");
          handleFullImage();
          setLoading(false);
          return;
      }
      
      const newObjects = boxes.map((box, idx) => ({
        id: `obj-${idx}-${Date.now()}`,
        box,
        label: box.label || `Part ${idx + 1}`,
        selected: true,
      }));
      setObjects(newObjects);
      
      // In Scan mode, we might not want to remove background by default unless requested
      // But user preference usually is Yes. Let's auto-sample corner for scan too.
      if (imgRef.current) {
          const autoColor = getColorAt(imgRef.current, 0, 0);
          setOptions(prev => ({ ...prev, targetColor: autoColor, removeBackground: true }));
      }

    } catch (err) {
      console.error(err);
      handleFullImage(); // Fallback
    } finally {
      setLoading(false);
      setLoadingText("");
    }
  };

  const handleProcess = async () => {
    if (!imageSrc) return;
    setLoading(true);
    const selected = objects.filter(o => o.selected);
    const assets: {id: string, url: string}[] = [];

    for (let i = 0; i < selected.length; i++) {
        const obj = selected[i];
        setLoadingText(selected.length > 1 ? `Processing ${i + 1}/${selected.length}` : "Processing...");
        try {
            // processCrop will handle null targetColor by auto-detecting
            let finalUrl = await processCrop(imageSrc, obj.box, exportSize, options);
            assets.push({ id: obj.id, url: finalUrl });
        } catch (e) {
            console.error(`Failed to process ${obj.id}`, e);
        }
    }

    setProcessedAssets(assets);
    setLoading(false);
  };

  const handleImageClick = (e: React.MouseEvent) => {
    if (!pickingColor || !imgRef.current) return;
    
    const rect = imgRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (imgRef.current.naturalWidth / rect.width);
    const y = (e.clientY - rect.top) * (imgRef.current.naturalHeight / rect.height);
    
    const hex = getColorAt(imgRef.current, x, y);
    if (hex) {
        setOptions(prev => ({ ...prev, targetColor: hex, removeBackground: true }));
    }
    setPickingColor(false);
  };

  // --- RESULTS VIEW ---
  if (processedAssets.length > 0) {
    return (
      <div className="flex flex-col h-full p-6 space-y-6 animate-in fade-in slide-in-from-bottom-8">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Sparkles className="text-emerald-400" size={24} /> 
            Success!
          </h2>
          <button 
            onClick={() => setProcessedAssets([])}
            className="px-4 py-2 bg-slate-800 rounded-lg text-sm font-bold text-slate-400 hover:text-white border border-white/10"
          >
            Back to Edit
          </button>
        </div>
        <div className={`grid gap-4 overflow-y-auto pb-20 custom-scrollbar ${processedAssets.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {processedAssets.map(asset => (
            <div key={asset.id} className="bg-slate-800/50 rounded-2xl p-4 flex flex-col items-center border border-white/5 relative group">
              <div className="w-full aspect-square flex items-center justify-center bg-[url('https://www.transparenttextures.com/patterns/stardust.png')] bg-slate-900 rounded-xl mb-3 border border-white/5 overflow-hidden">
                <img src={asset.url} className="max-w-full max-h-full object-contain" alt="asset" />
              </div>
              <a 
                href={asset.url} 
                download={`asset-${asset.id}.png`}
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-black border border-emerald-400/50 text-sm py-3 rounded-xl text-center font-bold transition-all shadow-lg shadow-emerald-900/20"
              >
                Download PNG
              </a>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // --- EDITOR VIEW ---
  return (
    <div className="flex flex-col h-full relative">
      <div className="absolute top-4 left-4 z-40">
          <button onClick={onBack} className="p-3 bg-black/60 backdrop-blur-md rounded-full text-white hover:bg-black/80 border border-white/10 shadow-xl transition-transform active:scale-95">
              <ArrowLeft size={20} />
          </button>
      </div>

      {/* WORKSPACE AREA */}
      <div className="flex-1 bg-[#050505] overflow-hidden relative flex items-center justify-center p-6">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-slate-900/40 to-black pointer-events-none"></div>
        
        {imageSrc && (
          <div ref={containerRef} className="relative inline-block max-w-full max-h-full shadow-2xl z-10">
            <img 
              ref={imgRef} 
              src={imageSrc} 
              alt="Workplace" 
              className={`max-w-full max-h-[55vh] object-contain rounded-lg transition-all 
                ${pickingColor ? 'cursor-crosshair ring-2 ring-emerald-500' : ''} 
                ${objects.length === 0 ? 'opacity-100' : 'opacity-100'}
              `}
              onClick={handleImageClick}
            />
            
            {/* Box Overlays */}
            {!loading && objects.map(obj => (
              <div
                key={obj.id}
                onClick={() => setObjects(prev => prev.map(o => o.id === obj.id ? { ...o, selected: !o.selected } : o))}
                className={`absolute border-2 transition-all cursor-pointer rounded-sm ${
                  obj.selected 
                    ? 'border-emerald-400 shadow-[0_0_15px_rgba(52,211,153,0.4)] bg-emerald-400/10' 
                    : 'border-slate-500/50 hover:border-slate-300'
                }`}
                style={{
                  top: `${obj.box.ymin * 100}%`,
                  left: `${obj.box.xmin * 100}%`,
                  width: `${(obj.box.xmax - obj.box.xmin) * 100}%`,
                  height: `${(obj.box.ymax - obj.box.ymin) * 100}%`,
                }}
              >
                  {obj.selected && objects.length > 1 && (
                      <div className="absolute -top-6 left-0 bg-emerald-500 text-black text-[10px] px-1.5 py-0.5 font-bold rounded shadow-sm">
                          {obj.label}
                      </div>
                  )}
              </div>
            ))}
          </div>
        )}
        
        {loading && (
           <div className="absolute inset-0 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center z-50">
             <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500 mb-4"></div>
             <p className="text-emerald-400 font-bold animate-pulse text-sm tracking-wide">{loadingText}</p>
           </div>
        )}
        
        {pickingColor && (
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-black/80 backdrop-blur text-white px-6 py-3 rounded-full border border-emerald-500/50 text-sm font-bold animate-bounce z-50 shadow-2xl flex items-center gap-2">
                <Pipette size={16} /> Tap color on image to remove
            </div>
        )}
      </div>

      {/* TOOLBAR */}
      <div className="bg-[#0a0a0c] border-t border-white/5 p-5 space-y-5 rounded-t-3xl shadow-[0_-10px_40px_rgba(0,0,0,0.6)] z-20">
        
        {/* STEP 1: CHOOSE ACTION (Only shown if nothing selected) */}
        {objects.length === 0 && (
            <div className="grid grid-cols-2 gap-4">
                <button 
                    onClick={handleFullImage}
                    className="group flex flex-col items-center justify-center gap-3 p-5 rounded-2xl bg-slate-800/50 hover:bg-emerald-900/20 border border-white/5 hover:border-emerald-500/50 transition-all active:scale-[0.98]"
                >
                    <div className="p-3 rounded-full bg-slate-900 group-hover:bg-emerald-500/20 text-slate-300 group-hover:text-emerald-400 transition-colors">
                        <Maximize size={24} />
                    </div>
                    <div className="text-center">
                        <div className="text-sm font-bold text-slate-200">Full Image</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">Remove Background</div>
                    </div>
                </button>

                <button 
                    onClick={handleScan}
                    className="group flex flex-col items-center justify-center gap-3 p-5 rounded-2xl bg-slate-800/50 hover:bg-indigo-900/20 border border-white/5 hover:border-indigo-500/50 transition-all active:scale-[0.98]"
                >
                     <div className="p-3 rounded-full bg-slate-900 group-hover:bg-indigo-500/20 text-slate-300 group-hover:text-indigo-400 transition-colors">
                        <Crop size={24} />
                    </div>
                    <div className="text-center">
                        <div className="text-sm font-bold text-slate-200">Scan Objects</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">Auto Crop Sprites</div>
                    </div>
                </button>
            </div>
        )}

        {/* STEP 2: EDITING CONTROLS (Shown when objects selected) */}
        {objects.length > 0 && (
            <div className="space-y-4 animate-in slide-in-from-bottom-4 fade-in">
                {/* Header for Editing */}
                <div className="flex justify-between items-center px-1">
                    <div className="flex items-center gap-2">
                        {objects.length > 1 ? <Crop size={16} className="text-indigo-400"/> : <Maximize size={16} className="text-emerald-400"/>}
                        <h3 className="text-sm font-bold text-slate-200">
                            {objects.length > 1 ? 'Multi-Object Mode' : 'Background Remover'}
                        </h3>
                    </div>
                    <button onClick={() => setObjects([])} className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 bg-red-500/10 px-2 py-1 rounded-md transition-colors">
                        <Trash2 size={12}/> Cancel
                    </button>
                </div>

                <div className="grid grid-cols-[1.5fr_1fr] gap-3">
                    {/* Background Settings */}
                    <div className="bg-white/5 p-3 rounded-2xl border border-white/5 flex flex-col justify-between">
                         <div className="flex justify-between items-center mb-2">
                             <span className="text-[10px] font-bold uppercase text-slate-500">Target Color</span>
                             <div className="flex items-center gap-2">
                                 <div className="text-[10px] text-slate-500">Tolerance</div>
                                 <input 
                                    type="number" 
                                    value={options.tolerance}
                                    onChange={(e) => setOptions({...options, tolerance: parseInt(e.target.value)})}
                                    className="w-10 bg-slate-800 text-center text-[10px] rounded border border-white/10"
                                 />
                             </div>
                         </div>
                         
                         <div className="flex gap-2">
                             <button 
                                onClick={() => setPickingColor(!pickingColor)}
                                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border transition-all ${pickingColor ? 'bg-emerald-500 text-black border-emerald-400' : 'bg-black/30 border-white/10 hover:bg-white/5'}`}
                             >
                                 <Pipette size={14} />
                                 <span className="text-xs font-bold">{pickingColor ? 'Tap Image' : 'Pick'}</span>
                             </button>
                             <div 
                                className="w-10 rounded-xl border border-white/10 shadow-inner"
                                style={{backgroundColor: options.targetColor || 'transparent', backgroundImage: !options.targetColor ? 'linear-gradient(45deg, #333 25%, transparent 25%), linear-gradient(-45deg, #333 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #333 75%), linear-gradient(-45deg, transparent 75%, #333 75%)' : 'none', backgroundSize: '10px 10px'}}
                                title="Target Color (Auto if transparent)"
                             />
                         </div>
                    </div>
                    
                    {/* Toggles */}
                    <div className="flex flex-col gap-2">
                        <button 
                            onClick={() => setOptions(o => ({...o, removeBackground: !o.removeBackground}))}
                            className={`flex-1 flex items-center justify-center gap-2 rounded-xl border text-[10px] font-bold transition-all ${options.removeBackground ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400' : 'bg-white/5 border-white/5 text-slate-500'}`}
                        >
                            <Layers size={14} /> Remove BG
                        </button>
                        <button 
                            onClick={() => setOptions(o => ({...o, smoothEdges: !o.smoothEdges}))}
                            className={`flex-1 flex items-center justify-center gap-2 rounded-xl border text-[10px] font-bold transition-all ${options.smoothEdges ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-400' : 'bg-white/5 border-white/5 text-slate-500'}`}
                        >
                            <Wand2 size={14} /> Smooth
                        </button>
                    </div>
                </div>

                <button 
                    onClick={handleProcess}
                    disabled={objects.filter(o => o.selected).length === 0}
                    className="w-full bg-white text-black hover:bg-slate-200 py-4 rounded-xl font-bold flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(255,255,255,0.1)] active:scale-[0.98] transition-all"
                >
                    <Sparkles size={18} className="text-emerald-600" />
                    {objects.length > 1 ? 'Extract All Assets' : 'Process Image'}
                </button>
            </div>
        )}
      </div>
    </div>
  );
};