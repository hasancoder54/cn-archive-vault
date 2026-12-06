"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { Box, RotateCw, Grid3X3 } from "lucide-react";

interface Model3DViewerProps {
  url: string;
  ext: string;
  filename: string;
}

const SUPPORTED_3D = new Set(["glb", "gltf", "obj", "stl"]);

export default function Model3DViewer({ url, ext, filename }: Model3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const modelRef = useRef<THREE.Object3D | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const autoRotateRef = useRef(autoRotate);

  const lowerExt = ext.toLowerCase();
  const isSupported = SUPPORTED_3D.has(lowerExt);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    if (!modelRef.current) return;
    modelRef.current.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && "wireframe" in m) {
            (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        }
      }
    });
  }, [wireframe]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !isSupported) return;

    const width = el.clientWidth || 640;
    const height = 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0b0f18");

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 1000);
    camera.position.set(2.8, 2.2, 3.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 1.6;
    controlsRef.current = controls;

    const grid = new THREE.GridHelper(10, 20, 0x1e293b, 0x111827);
    scene.add(grid);

    scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const keyLight = new THREE.DirectionalLight(0x38bdf8, 1.8);
    keyLight.position.set(4, 6, 4);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xf59e0b, 1.1);
    rimLight.position.set(-4, 3, -4);
    scene.add(rimLight);

    const fitAndAdd = (obj: THREE.Object3D) => {
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      obj.scale.multiplyScalar(2.2 / maxDim);

      const scaledBox = new THREE.Box3().setFromObject(obj);
      const center = scaledBox.getCenter(new THREE.Vector3());
      obj.position.sub(center);
      obj.position.y += scaledBox.getSize(new THREE.Vector3()).y / 2;

      modelRef.current = obj;
      scene.add(obj);
      setLoadedUrl(url);
    };

    if (lowerExt === "glb" || lowerExt === "gltf") {
      new GLTFLoader().load(
        url,
        (gltf) => fitAndAdd(gltf.scene),
        undefined,
        () => {
          setError("GLTF/GLB modeli yüklenemedi.");
          setLoadedUrl(url);
        }
      );
    } else if (lowerExt === "obj") {
      new OBJLoader().load(
        url,
        (obj) => fitAndAdd(obj),
        undefined,
        () => {
          setError("OBJ modeli yüklenemedi.");
          setLoadedUrl(url);
        }
      );
    } else if (lowerExt === "stl") {
      new STLLoader().load(
        url,
        (geometry) => {
          const mat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            roughness: 0.4,
            metalness: 0.2,
          });
          fitAndAdd(new THREE.Mesh(geometry, mat));
        },
        undefined,
        () => {
          setError("STL modeli yüklenemedi.");
          setLoadedUrl(url);
        }
      );
    }

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!containerRef.current) return;
      const w = containerRef.current.clientWidth || 640;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      renderer.dispose();
    };
  }, [url, lowerExt, isSupported]);

  const loading = isSupported && loadedUrl !== url && !error;

  return (
    <div className="w-full bg-[#0d111a] border border-slate-800 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900/70 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <Box className="w-4 h-4 text-cyan-400" />
          <span>{filename} • 3D Model İnceleyici (Sürükle / Yakınlaştır)</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWireframe((w) => !w)}
            className={`px-2 py-1 rounded flex items-center gap-1 ${
              wireframe ? "bg-cyan-500/20 text-cyan-300" : "bg-slate-800 text-slate-300"
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" /> Wireframe
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((r) => !r)}
            className={`px-2 py-1 rounded flex items-center gap-1 ${
              autoRotate ? "bg-cyan-500/20 text-cyan-300" : "bg-slate-800 text-slate-300"
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" /> Döndür
          </button>
        </div>
      </div>

      <div className="relative">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0b0f18]/80 text-cyan-400 text-sm z-10">
            3D Model yükleniyor...
          </div>
        )}
        {(!isSupported || error) && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0b0f18] text-amber-300 text-sm p-6 text-center z-10">
            {error ||
              `.${ext} formatı için tarayıcı 3D önizlemesi desteklenmiyor; indirerek açabilirsiniz.`}
          </div>
        )}
        <div ref={containerRef} className="w-full h-[420px]" />
      </div>
    </div>
  );
}
