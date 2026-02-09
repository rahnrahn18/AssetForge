import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, Box, Download, Grid, Layers, RotateCw, Video, Terminal, Cpu, Move } from 'lucide-react';
import { loadImage } from '../services/imageProcessor';
import { generateVoxelMeshAsync, exportToOBJ, generate3DSpritesheet } from '../services/threeGen';
import { ProcessingMode } from '../types';

interface Character3DizerProps {
    imageSrc: string;
    onBack: () => void;
    processingMode: ProcessingMode;
}

export const Character3Dizer: React.FC<Character3DizerProps> = ({ imageSrc, onBack, processingMode }) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const [loading, setLoading] = useState(true);
    const [progress, setProgress] = useState(0);
    const [logs, setLogs] = useState<string[]>([]);
    const [sceneRef, setSceneRef] = useState<{scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer, model: THREE.Group} | null>(null);
    const [autoRotate, setAutoRotate] = useState(true);
    const [spritesheetUrl, setSpritesheetUrl] = useState<string | null>(null);

    // Interaction State
    const isDragging = useRef(false);
    const previousMousePosition = useRef({ x: 0, y: 0 });

    // Helper to add logs
    const addLog = (msg: string) => {
        setLogs(prev => [...prev.slice(-8), `[${new Date().toLocaleTimeString().split(' ')[0]}] ${msg}`]);
    };

    // Three.js Initialization
    useEffect(() => {
        if (!mountRef.current) return;

        const width = mountRef.current.clientWidth;
        const height = mountRef.current.clientHeight;

        const scene = new THREE.Scene();

        const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
        camera.position.z = 40;
        camera.position.y = 5;

        const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
        renderer.setSize(width, height);
        mountRef.current.appendChild(renderer.domElement);

        // Lights
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
        scene.add(ambientLight);
        const dirLight = new THREE.DirectionalLight(0xffffff, 1);
        dirLight.position.set(10, 20, 10);
        scene.add(dirLight);
        const backLight = new THREE.DirectionalLight(0xff4444, 0.5); // Red rim light for cool effect
        backLight.position.set(-10, 10, -20);
        scene.add(backLight);

        // Process Image
        const process = async () => {
            try {
                addLog("Initializing Image buffer...");
                const img = await loadImage(imageSrc);
                const canvas = document.createElement('canvas');
                // Downscale for performance if needed, but keeping quality high for now
                const scale = Math.min(1, 128 / Math.max(img.width, img.height));
                canvas.width = Math.floor(img.width * scale);
                canvas.height = Math.floor(img.height * scale);
                const ctx = canvas.getContext('2d');
                ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
                const imageData = ctx?.getImageData(0, 0, canvas.width, canvas.height);

                if (imageData) {
                    addLog(`Bitmap Loaded: ${canvas.width}x${canvas.height}`);
                    addLog("Starting Voxelization Engine...");
                    
                    const voxelGroup = await generateVoxelMeshAsync(imageData, 0.5, (msg, pct) => {
                        addLog(msg);
                        setProgress(pct * 100);
                    });

                    scene.add(voxelGroup);
                    
                    // Center pivot
                    const box = new THREE.Box3().setFromObject(voxelGroup);
                    const center = box.getCenter(new THREE.Vector3());
                    voxelGroup.position.sub(center);
                    
                    setSceneRef({ scene, camera, renderer, model: voxelGroup });
                    addLog("Rendering Final Mesh...");
                }
            } catch (e) {
                console.error("3D Gen Error", e);
                addLog("CRITICAL ERROR IN MESH GEN");
            } finally {
                setTimeout(() => setLoading(false), 500); // Small delay to show 100%
            }
        };

        process();

        // Animation Loop
        let animationId: number;
        const animate = () => {
            animationId = requestAnimationFrame(animate);
            renderer.render(scene, camera);
        };
        animate();

        return () => {
            cancelAnimationFrame(animationId);
            if (mountRef.current && renderer.domElement) {
                mountRef.current.removeChild(renderer.domElement);
            }
            renderer.dispose();
        };
    }, []);

    // Auto Rotate Effect
    useEffect(() => {
        let interval: any;
        if (sceneRef?.model && autoRotate && !loading) {
            interval = setInterval(() => {
                sceneRef.model.rotation.y += 0.01;
            }, 16);
        }
        return () => clearInterval(interval);
    }, [autoRotate, sceneRef, loading]);

    // Input Handlers for Manual Rotation
    const handleStart = (clientX: number, clientY: number) => {
        isDragging.current = true;
        previousMousePosition.current = { x: clientX, y: clientY };
        setAutoRotate(false); // Stop auto rotate when user interacts
    };

    const handleMove = (clientX: number, clientY: number) => {
        if (!isDragging.current || !sceneRef?.model) return;
        
        const deltaX = clientX - previousMousePosition.current.x;
        const deltaY = clientY - previousMousePosition.current.y;

        sceneRef.model.rotation.y += deltaX * 0.01;
        sceneRef.model.rotation.x += deltaY * 0.01;

        previousMousePosition.current = { x: clientX, y: clientY };
    };

    const handleEnd = () => {
        isDragging.current = false;
    };

    const handleExportOBJ = () => {
        if (!sceneRef?.model) return;
        const objContent = exportToOBJ(sceneRef.model);
        const blob = new Blob([objContent], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'character_mesh.obj';
        a.click();
    };

    const handleGenerateSpritesheet = async () => {
        if (!sceneRef) return;
        // Temporarily show loading state without logs reset
        const url = await generate3DSpritesheet(sceneRef.scene, sceneRef.camera, sceneRef.renderer, sceneRef.model);
        setSpritesheetUrl(url);
    };

    return (
        <div className="flex flex-col h-full bg-slate-950 relative font-mono">
            <div className="absolute top-4 left-4 z-20">
                <button onClick={onBack} className="p-2 bg-black/50 backdrop-blur rounded-full text-white hover:bg-black/70 border border-white/10">
                    <ArrowLeft size={18} />
                </button>
            </div>

            {/* 3D Viewport & Input Layer */}
            <div 
                className="flex-1 relative overflow-hidden bg-[#050505] cursor-move" 
                ref={mountRef}
                onMouseDown={(e) => handleStart(e.clientX, e.clientY)}
                onMouseMove={(e) => handleMove(e.clientX, e.clientY)}
                onMouseUp={handleEnd}
                onMouseLeave={handleEnd}
                onTouchStart={(e) => handleStart(e.touches[0].clientX, e.touches[0].clientY)}
                onTouchMove={(e) => handleMove(e.touches[0].clientX, e.touches[0].clientY)}
                onTouchEnd={handleEnd}
            >
                {/* Background Grid Effect */}
                <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:20px_20px] pointer-events-none"></div>

                {/* Loading / Data Stream Overlay */}
                {loading && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center z-30 bg-black/90 backdrop-blur-md p-6">
                        <div className="w-full max-w-md bg-black border border-emerald-500/30 rounded-lg p-4 shadow-[0_0_30px_rgba(16,185,129,0.1)] font-mono text-xs">
                            <div className="flex items-center justify-between mb-4 border-b border-emerald-900/50 pb-2">
                                <div className="flex items-center gap-2 text-emerald-500">
                                    <Terminal size={14} />
                                    <span className="font-bold">VOXEL_ENGINE_V1.0</span>
                                </div>
                                <div className="flex gap-1">
                                    <div className="w-2 h-2 rounded-full bg-red-500/50"></div>
                                    <div className="w-2 h-2 rounded-full bg-yellow-500/50"></div>
                                    <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
                                </div>
                            </div>
                            
                            <div className="h-48 overflow-hidden flex flex-col justify-end mb-4 space-y-1">
                                {logs.map((log, i) => (
                                    <div key={i} className="text-emerald-400/80 truncate animate-in slide-in-from-left-2 duration-100">
                                        <span className="text-emerald-700 mr-2">{'>'}</span>
                                        {log}
                                    </div>
                                ))}
                                <div className="text-emerald-500 animate-pulse">_</div>
                            </div>

                            <div className="relative h-2 bg-emerald-900/30 rounded-full overflow-hidden">
                                <div 
                                    className="absolute top-0 left-0 h-full bg-emerald-500 transition-all duration-75 ease-linear"
                                    style={{ width: `${progress}%` }}
                                ></div>
                            </div>
                            <div className="flex justify-between mt-1 text-[10px] text-emerald-600">
                                <span>PROCESSING_CHUNKS</span>
                                <span>{Math.round(progress)}%</span>
                            </div>
                        </div>
                    </div>
                )}
                
                {/* Interaction Hint */}
                {!loading && (
                    <div className="absolute top-4 right-4 pointer-events-none z-10 flex flex-col items-end gap-1">
                        <div className="bg-black/40 backdrop-blur text-white/50 text-[10px] px-2 py-1 rounded border border-white/5 flex items-center gap-1">
                            <Move size={10} /> Drag to Rotate
                        </div>
                        <div className="bg-black/40 backdrop-blur text-white/50 text-[10px] px-2 py-1 rounded border border-white/5">
                            {autoRotate ? "AUTO_ROT: ON" : "AUTO_ROT: OFF"}
                        </div>
                    </div>
                )}
            </div>

            {/* Spritesheet Result Overlay */}
            {spritesheetUrl && (
                <div className="absolute inset-0 z-40 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center p-6 animate-in zoom-in-90">
                    <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                        <Grid className="text-emerald-500" /> Sprite Atlas Ready
                    </h3>
                    <img src={spritesheetUrl} className="max-w-full border border-emerald-500/50 rounded-lg bg-black/50 shadow-2xl" />
                    <div className="flex gap-4 mt-6">
                         <a href={spritesheetUrl} download="3d_spritesheet.png" className="bg-emerald-600 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 hover:bg-emerald-500 shadow-lg shadow-emerald-500/20">
                             <Download size={18} /> Download PNG
                         </a>
                         <button onClick={() => setSpritesheetUrl(null)} className="text-slate-400 font-bold px-4 hover:text-white">Close</button>
                    </div>
                </div>
            )}

            {/* Controls */}
            <div className="bg-[#0a0a0a] border-t border-emerald-500/20 p-5 rounded-t-3xl shadow-[0_-10px_40px_rgba(16,185,129,0.05)] z-20">
                 <div className="flex items-center justify-between mb-4">
                     <h2 className="text-lg font-bold text-white flex items-center gap-2 font-sans">
                         <Box className="text-emerald-500" /> 
                         <span className="tracking-tight">3D Builder</span>
                         {!loading && <span className="text-[10px] bg-emerald-500/10 text-emerald-500 px-1.5 py-0.5 rounded ml-2">LIVE</span>}
                     </h2>
                     <button 
                        onClick={() => setAutoRotate(!autoRotate)}
                        className={`p-2 rounded-lg border transition-all ${autoRotate ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400' : 'bg-white/5 border-white/10 text-slate-400'}`}
                     >
                         <RotateCw size={18} className={autoRotate ? "animate-spin" : ""} />
                     </button>
                 </div>

                 <div className="grid grid-cols-2 gap-3">
                     <button 
                        onClick={handleExportOBJ}
                        disabled={loading}
                        className="bg-slate-900 hover:bg-slate-800 text-slate-200 py-4 rounded-xl font-bold flex flex-col items-center justify-center gap-2 border border-white/5 active:scale-[0.98] transition-transform disabled:opacity-50"
                     >
                         <Box size={20} className="text-blue-400" />
                         <span className="text-xs">Export .OBJ</span>
                     </button>
                     <button 
                        onClick={handleGenerateSpritesheet}
                        disabled={loading}
                        className="bg-slate-900 hover:bg-slate-800 text-slate-200 py-4 rounded-xl font-bold flex flex-col items-center justify-center gap-2 border border-white/5 active:scale-[0.98] transition-transform disabled:opacity-50"
                     >
                         <Grid size={20} className="text-emerald-400" />
                         <span className="text-xs">Capture Sheet</span>
                     </button>
                 </div>
                 
                 <div className="mt-4 flex items-center justify-center gap-2 text-[10px] text-slate-600 font-mono">
                     <Cpu size={10} />
                     {processingMode === ProcessingMode.ONLINE 
                        ? "AI_DEPTH_ANALYSIS_ACTIVE" 
                        : "LOCAL_VOXEL_COMPUTE_NODE"}
                 </div>
            </div>
        </div>
    );
};