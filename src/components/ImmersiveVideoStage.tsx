import { useEffect, useRef, useState } from "react";
import {
  BackSide,
  Camera,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  SphereGeometry,
  VideoTexture,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Expand, Glasses, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getStreamFormat, type StreamFormat } from "@/lib/stream-formats";

type Props = {
  video: HTMLVideoElement | null;
  format: StreamFormat;
};

export function ImmersiveVideoStage({ video, format }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const selectedEyeRef = useRef<"left" | "right">("left");
  const [selectedEye, setSelectedEye] = useState<"left" | "right">("left");
  const [xrSupported, setXrSupported] = useState(false);
  const [xrActive, setXrActive] = useState(false);
  const [renderError, setRenderError] = useState(false);
  const definition = getStreamFormat(format);
  const isStereo = definition.stereo !== "mono";

  useEffect(() => {
    let active = true;
    const checkSupport = async () => {
      if (!navigator.xr) return;
      try {
        const supported = await navigator.xr.isSessionSupported("immersive-vr");
        if (active) setXrSupported(supported);
      } catch {
        if (active) setXrSupported(false);
      }
    };
    void checkSupport();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !video) return;

    let renderer: WebGLRenderer | null = null;
    let controls: OrbitControls | null = null;
    let geometry: SphereGeometry | null = null;
    let material: MeshBasicMaterial | null = null;
    let texture: VideoTexture | null = null;
    let resizeObserver: ResizeObserver | null = null;

    try {
      renderer = new WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(host.clientWidth, host.clientHeight, false);
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType("local");
      renderer.domElement.setAttribute("aria-label", "Immersive live video viewport");
      renderer.domElement.setAttribute("role", "img");
      host.replaceChildren(renderer.domElement);
      rendererRef.current = renderer;

      const camera = new PerspectiveCamera(80, host.clientWidth / Math.max(host.clientHeight, 1), 0.01, 30);
      camera.position.set(0, 0, 0.1);
      const scene = new Scene();

      texture = new VideoTexture(video);
      texture.colorSpace = SRGBColorSpace;
      texture.minFilter = LinearFilter;
      texture.magFilter = LinearFilter;
      texture.generateMipmaps = false;
      if (definition.stereo === "sbs") texture.repeat.set(0.5, 1);
      if (definition.stereo === "tb") texture.repeat.set(1, 0.5);

      geometry = new SphereGeometry(
        10,
        64,
        48,
        definition.projection === "hemisphere" ? Math.PI : 0,
        definition.projection === "hemisphere" ? Math.PI : Math.PI * 2,
      );
      material = new MeshBasicMaterial({ map: texture, side: BackSide, toneMapped: false });
      const sphere = new Mesh(geometry, material);
      scene.add(sphere);

      material.onBeforeRender = (activeRenderer, _scene, activeCamera: Camera) => {
        if (!isStereo || !texture) return;
        const eyeCameras = activeRenderer.xr.getCamera().cameras;
        const cameraEye = eyeCameras.indexOf(activeCamera as (typeof eyeCameras)[number]);
        const eyeIndex = activeRenderer.xr.isPresenting
          ? Math.max(cameraEye, 0)
          : selectedEyeRef.current === "right"
            ? 1
            : 0;
        if (definition.stereo === "sbs") {
          texture.offset.set(eyeIndex * 0.5, 0);
        } else {
          texture.offset.set(0, eyeIndex === 0 ? 0.5 : 0);
        }
        texture.updateMatrix();
      };

      controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.enableZoom = false;
      controls.target.set(0, 0, 0);
      controls.update();
      controlsRef.current = controls;

      const onSessionStart = () => setXrActive(true);
      const onSessionEnd = () => setXrActive(false);
      renderer.xr.addEventListener("sessionstart", onSessionStart);
      renderer.xr.addEventListener("sessionend", onSessionEnd);

      let firstFrame = true;
      renderer.setAnimationLoop(() => {
        if (!renderer?.xr.isPresenting) controls?.update();
        renderer?.render(scene, camera);
        if (firstFrame) {
          host.dataset["sceneReady"] = "true";
          firstFrame = false;
        }
      });

      resizeObserver = new ResizeObserver(() => {
        if (!renderer || !host.clientWidth || !host.clientHeight) return;
        camera.aspect = host.clientWidth / host.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(host.clientWidth, host.clientHeight, false);
      });
      resizeObserver.observe(host);

      return () => {
        renderer?.xr.removeEventListener("sessionstart", onSessionStart);
        renderer?.xr.removeEventListener("sessionend", onSessionEnd);
        resizeObserver?.disconnect();
        renderer?.setAnimationLoop(null);
        if (renderer?.xr.isPresenting) void renderer.xr.getSession()?.end();
        controls?.dispose();
        geometry?.dispose();
        material?.dispose();
        texture?.dispose();
        renderer?.dispose();
        renderer?.domElement.remove();
        rendererRef.current = null;
        controlsRef.current = null;
      };
    } catch {
      setRenderError(true);
      resizeObserver?.disconnect();
      renderer?.setAnimationLoop(null);
      controls?.dispose();
      geometry?.dispose();
      material?.dispose();
      texture?.dispose();
      renderer?.dispose();
      renderer?.domElement.remove();
      rendererRef.current = null;
      controlsRef.current = null;
      return undefined;
    }
  }, [definition.projection, definition.stereo, isStereo, video]);

  const chooseEye = (eye: "left" | "right") => {
    selectedEyeRef.current = eye;
    setSelectedEye(eye);
  };

  const toggleHeadset = async () => {
    const renderer = rendererRef.current;
    if (renderer?.xr.isPresenting) {
      await renderer.xr.getSession()?.end();
      return;
    }
    try {
      const session = await navigator.xr?.requestSession("immersive-vr", {
        optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"],
      });
      if (!session) return;
      if (!renderer) {
        await session.end();
        return;
      }
      await renderer.xr.setSession(session);
    } catch {
      toast.error("Could not start headset mode on this device.");
    }
  };

  const toggleFullscreen = async () => {
    const target = hostRef.current?.parentElement;
    if (!target) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await target.requestFullscreen();
    } catch {
      toast.error("Full screen is unavailable in this browser.");
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-muted">
      <div ref={hostRef} className="absolute inset-0" />
      <div className="absolute left-3 top-3">
        <Badge variant="secondary">{definition.badgeLabel}</Badge>
      </div>
      {renderError && (
        <div className="absolute inset-0 grid place-items-center bg-background/90 px-6 text-center text-sm text-muted-foreground">
          This device could not start the immersive viewer. Try standard video or another browser.
        </div>
      )}
      {!video && !renderError && (
        <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">
          Preparing immersive video…
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 bg-background/85 p-2">
        {isStereo && !xrActive ? (
          <div className="flex items-center gap-1" role="group" aria-label="Stereo preview eye">
            <Button
              type="button"
              size="sm"
              variant={selectedEye === "left" ? "secondary" : "ghost"}
              aria-pressed={selectedEye === "left"}
              onClick={() => chooseEye("left")}
            >
              Left eye
            </Button>
            <Button
              type="button"
              size="sm"
              variant={selectedEye === "right" ? "secondary" : "ghost"}
              aria-pressed={selectedEye === "right"}
              onClick={() => chooseEye("right")}
            >
              Right eye
            </Button>
          </div>
        ) : (
          <span className="px-2 text-xs text-muted-foreground">Drag to look around</span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title="Recenter view"
            aria-label="Recenter view"
            onClick={() => controlsRef.current?.reset()}
          >
            <RotateCcw className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title="Full screen"
            aria-label="Full screen"
            onClick={() => void toggleFullscreen()}
          >
            <Expand className="h-4 w-4" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!xrSupported && !xrActive}
            onClick={() => void toggleHeadset()}
            title={xrSupported ? "Enter headset mode" : "WebXR is not available in this browser or device"}
          >
            <Glasses className="mr-1.5 h-4 w-4" aria-hidden />
            {xrActive ? "Exit VR" : "Enter VR"}
          </Button>
        </div>
      </div>
    </div>
  );
}