import * as THREE from 'three';

/**
 * Calculates a "Smart Depth" map.
 * Pixels closer to the "center of mass" of the image get thicker Z-depth.
 * This makes the character look puffy/rounded instead of flat.
 */
const calculateDepthMap = (data: Uint8ClampedArray, width: number, height: number): Float32Array => {
    const depths = new Float32Array(width * height);
    
    // Find bounds of non-transparent pixels
    let minX = width, maxX = 0, minY = height, maxY = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (data[(y * width + x) * 4 + 3] > 20) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
    }

    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const maxDist = Math.sqrt(Math.pow(maxX - minX, 2) + Math.pow(maxY - minY, 2)) / 2;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const idx = (y * width + x) * 4;
            if (data[idx + 3] > 20) {
                // Distance from center
                const dist = Math.sqrt(Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2));
                // Normalized thickness (0 to 1)
                let thickness = 1 - (dist / maxDist);
                if (thickness < 0.2) thickness = 0.2; // Minimum thickness
                depths[y * width + x] = thickness;
            } else {
                depths[y * width + x] = 0;
            }
        }
    }
    return depths;
};

/**
 * Async Voxel Generator to allow UI updates (Matrix view)
 */
export const generateVoxelMeshAsync = async (
    imageData: ImageData, 
    voxelSize: number = 0.5,
    onProgress: (log: string, progress: number) => void
): Promise<THREE.Group> => {
    const group = new THREE.Group();
    const { width, height, data } = imageData;
    const depths = calculateDepthMap(data, width, height);

    const geometry = new THREE.BoxGeometry(voxelSize, voxelSize, voxelSize);
    
    // Optimization: Downsample if image is huge. 
    const step = width > 128 ? 2 : 1;
    const totalPixels = (height / step) * (width / step);
    let processed = 0;

    // Process in chunks to let UI breathe
    for (let y = 0; y < height; y += step) {
        
        // Every 5 rows, yield to the main thread and update logs
        if (y % 5 === 0) {
            const percent = processed / totalPixels;
            onProgress(`Scanning Row Y:${y} | Depth Calc...`, percent);
            await new Promise(r => setTimeout(r, 0)); 
        }

        for (let x = 0; x < width; x += step) {
            processed++;
            const idx = (y * width + x) * 4;
            const alpha = data[idx + 3];

            if (alpha > 50) {
                const r = data[idx] / 255;
                const g = data[idx + 1] / 255;
                const b = data[idx + 2] / 255;
                
                // Log detailed pixel data occasionally
                if (Math.random() > 0.99) {
                     const hex = `#${((1 << 24) + (data[idx] << 16) + (data[idx+1] << 8) + data[idx+2]).toString(16).slice(1)}`;
                     onProgress(`> Voxel [${x},${y}] HEX:${hex} MESH_GEN`, processed / totalPixels);
                     await new Promise(r => setTimeout(r, 0));
                }

                // Smart Depth Extrusion
                const depthFactor = Math.floor(depths[y * width + x] * 8); 
                const layers = Math.max(1, depthFactor);

                for (let z = 0; z < layers; z++) {
                    const posX = (x - width / 2) * voxelSize;
                    const posY = -(y - height / 2) * voxelSize;
                    
                    const posZ_F = z * voxelSize;
                    const color = new THREE.Color(r, g, b);
                    
                    const material = new THREE.MeshStandardMaterial({ 
                        color: color,
                        roughness: 0.8,
                        metalness: 0.1
                    });
                    const cube = new THREE.Mesh(geometry, material);
                    cube.position.set(posX, posY, posZ_F);
                    group.add(cube);

                    if (z > 0) {
                        const cubeBack = new THREE.Mesh(geometry, material);
                        cubeBack.position.set(posX, posY, -posZ_F);
                        group.add(cubeBack);
                    }
                }
            }
        }
    }
    
    onProgress("Compiling Mesh Group...", 1);
    return group;
};

// ... existing export functions ...
export const exportToOBJ = (group: THREE.Group): string => {
    let output = "# AssetForge AI 3D Export\n";
    let vertCount = 1;

    group.traverse((child) => {
        if (child instanceof THREE.Mesh) {
            const geom = child.geometry;
            const pos = child.position;
            const color = child.material.color;

            // Simple Cube Vertices (Hardcoded for speed)
            const s = 0.25; // Half size
            
            // 8 vertices of a cube relative to center
            const vertices = [
                [-s, -s, s], [s, -s, s], [-s, s, s], [s, s, s],
                [-s, -s, -s], [s, -s, -s], [-s, s, -s], [s, s, -s]
            ];

            // Add Vertices
            vertices.forEach(v => {
                output += `v ${pos.x + v[0]} ${pos.y + v[1]} ${pos.z + v[2]} ${color.r} ${color.g} ${color.b}\n`;
            });

            // Add Faces (Quads)
            // Front, Back, Top, Bottom, Left, Right
            const faces = [
                [0, 1, 3, 2], [5, 4, 6, 7], [2, 3, 7, 6],
                [1, 0, 4, 5], [4, 0, 2, 6], [1, 5, 7, 3]
            ];

            faces.forEach(f => {
                output += `f ${vertCount + f[0]} ${vertCount + f[1]} ${vertCount + f[2]} ${vertCount + f[3]}\n`;
            });

            vertCount += 8;
        }
    });

    return output;
};

export const generate3DSpritesheet = async (
    scene: THREE.Scene, 
    camera: THREE.PerspectiveCamera, 
    renderer: THREE.WebGLRenderer, 
    model: THREE.Group
): Promise<string> => {
    const originalRot = model.rotation.clone();
    const snapshots: string[] = [];
    
    // Define Angles: Front, Side L, Back, Side R, Iso Front, Iso Back
    const angles = [
        { y: 0, x: 0 },         // Front
        { y: Math.PI / 2, x: 0 }, // Side Left
        { y: Math.PI, x: 0 },     // Back
        { y: -Math.PI / 2, x: 0 },// Side Right
        { y: Math.PI / 4, x: Math.PI / 6 }, // Iso
        { y: Math.PI, x: Math.PI / 6 }      // Top-ish
    ];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    // Frame size
    const size = 128;
    canvas.width = size * 3; // 3 cols
    canvas.height = size * 2; // 2 rows

    for (let i = 0; i < angles.length; i++) {
        const ang = angles[i];
        model.rotation.set(ang.x, ang.y, 0);
        renderer.render(scene, camera);
        
        const dataUrl = renderer.domElement.toDataURL('image/png');
        
        const img = new Image();
        img.src = dataUrl;
        await new Promise(r => img.onload = r);
        
        const col = i % 3;
        const row = Math.floor(i / 3);
        ctx?.drawImage(img, col * size, row * size, size, size);
    }

    // Reset
    model.rotation.copy(originalRot);
    renderer.render(scene, camera);

    return canvas.toDataURL('image/png');
};