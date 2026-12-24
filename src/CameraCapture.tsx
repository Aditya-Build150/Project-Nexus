import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, RefreshCw, X } from "lucide-react";

type Props = {
  onCapture: (file: File) => void;
  onClose: () => void;
};

type HandLandmark = { x: number; y: number; z: number };
type HandLandmarkerInstance = {
  detectForVideo: (video: HTMLVideoElement, timestamp: number) => { landmarks?: HandLandmark[][] };
  close: () => void;
};

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function palmWidth(points: HandLandmark[]) {
  return Math.hypot(points[5].x - points[17].x, points[5].y - points[17].y);
}

function isOpenPalm(points: HandLandmark[]) {
  if (points.length < 21) return false;
  const extended = [[8, 6], [12, 10], [16, 14], [20, 18]]
    .every(([tip, joint]) => points[tip].y < points[joint].y - 0.025);
  const width = palmWidth(points);
  const thumbSpread = Math.hypot(points[4].x - points[5].x, points[4].y - points[5].y);
  return extended && width > 0 && thumbSpread > width * 0.35;
}

export default function CameraCapture({ onCapture, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarkerInstance | null>(null);
  const frameRef = useRef<number | null>(null);
  const lastDetectRef = useRef(0);
  const palmSinceRef = useRef<number | null>(null);
  const cooldownRef = useRef(0);
  const capturedRef = useRef(false);
  const pinchRef = useRef<{ x: number; y: number; distance: number; lastSwitch: number } | null>(null);
  const brightnessRef = useRef(1);
  const zoomRef = useRef(1);
  const facingRef = useRef<"environment" | "user">("environment");
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState("");
  const [gestureReady, setGestureReady] = useState(false);
  const [gestureLoading, setGestureLoading] = useState(true);
  const [hint, setHint] = useState("Starting camera and gesture controls…");
  const [resolution, setResolution] = useState("");
  const [brightness, setBrightness] = useState(1);
  const [zoom, setZoom] = useState(1);

  useEffect(() => { facingRef.current = facing; }, [facing]);

  useEffect(() => {
    let cancelled = false;
    async function startCamera() {
      setCameraError("");
      setResolution("");
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera access is not supported in this browser. Use the Image button instead.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 3840 },
            height: { ideal: 2160 },
            frameRate: { ideal: 30, max: 30 }
          }
        });
        if (cancelled) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        const settings = track.getSettings();
        if (settings.width && settings.height) setResolution(`${settings.width} × ${settings.height}`);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setHint(gestureReady ? "Show an open palm to capture. Pinch and move to control the camera." : "Camera ready. Loading automatic hand controls…");
      } catch (error) {
        if (!cancelled) setCameraError(error instanceof Error ? error.message : "Could not start the camera.");
      }
    }
    void startCamera();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    };
  }, [facing]);

  useEffect(() => {
    let cancelled = false;
    async function loadGestures() {
      try {
        const moduleUrl = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm";
        const vision = await import(/* @vite-ignore */ moduleUrl);
        const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
        const options = {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
          runningMode: "VIDEO",
          numHands: 1,
          minHandDetectionConfidence: 0.65,
          minHandPresenceConfidence: 0.6,
          minTrackingConfidence: 0.6
        };
        let landmarker: HandLandmarkerInstance;
        try {
          landmarker = await vision.HandLandmarker.createFromOptions(fileset, options);
        } catch {
          landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
            ...options,
            baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" }
          });
        }
        if (cancelled) {
          landmarker.close();
          return;
        }
        landmarkerRef.current = landmarker;
        setGestureReady(true);
        setGestureLoading(false);
        setHint("Automatic gestures ready: open palm to capture, pinch to control.");
      } catch {
        if (!cancelled) {
          setGestureLoading(false);
          setHint("Hand controls could not load. Manual shutter and camera flip are still available.");
        }
      }
    }
    void loadGestures();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    landmarkerRef.current?.close();
  }, []);

  function switchCamera() {
    pinchRef.current = null;
    palmSinceRef.current = null;
    setFacing(value => value === "environment" ? "user" : "environment");
    setHint("Switching camera…");
  }

  function capturePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight || capturedRef.current) return;
    capturedRef.current = true;
    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;
    const cropWidth = sourceWidth / zoomRef.current;
    const cropHeight = sourceHeight / zoomRef.current;
    const sx = (sourceWidth - cropWidth) / 2;
    const sy = (sourceHeight - cropHeight) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(cropWidth);
    canvas.height = Math.round(cropHeight);
    const context = canvas.getContext("2d");
    if (!context) {
      capturedRef.current = false;
      setHint("Could not capture this frame. Try again.");
      return;
    }
    context.filter = `brightness(${brightnessRef.current})`;
    context.drawImage(video, sx, sy, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!blob) {
        capturedRef.current = false;
        setHint("Photo capture failed. Try again.");
        return;
      }
      onCapture(new File([blob], `nexus-camera-${Date.now()}.jpg`, { type: "image/jpeg" }));
      onClose();
    }, "image/jpeg", 0.96);
  }

  useEffect(() => {
    if (!gestureReady || cameraError) return;
    let active = true;
    const scan = (now: number) => {
      if (!active) return;
      frameRef.current = requestAnimationFrame(scan);
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;
      if (!video || !landmarker || video.readyState < 2 || now - lastDetectRef.current < 100) return;
      lastDetectRef.current = now;
      try {
        const result = landmarker.detectForVideo(video, now);
        const points = result.landmarks?.[0];
        if (!points || points.length < 21) {
          palmSinceRef.current = null;
          pinchRef.current = null;
          setHint("Show an open palm to take a photo, or pinch to control the camera.");
          return;
        }

        const width = palmWidth(points);
        const pinchDistance = Math.hypot(points[4].x - points[8].x, points[4].y - points[8].y);
        const midpoint = { x: (points[4].x + points[8].x) / 2, y: (points[4].y + points[8].y) / 2 };
        const pinching = width > 0 && (pinchRef.current ? pinchDistance < width * 1.3 : pinchDistance < width * 0.42);

        if (pinching) {
          palmSinceRef.current = null;
          if (!pinchRef.current) {
            pinchRef.current = { x: midpoint.x, y: midpoint.y, distance: Math.max(pinchDistance, width * 0.18), lastSwitch: 0 };
            setHint("Pinch detected: move up/down for brightness, left/right to flip, spread fingers to zoom.");
          } else {
            const gesture = pinchRef.current;
            const deltaX = midpoint.x - gesture.x;
            const deltaY = midpoint.y - gesture.y;
            if (Math.abs(deltaX) > 0.18 && now - gesture.lastSwitch > 1200) {
              gesture.lastSwitch = now;
              gesture.x = midpoint.x;
              gesture.y = midpoint.y;
              switchCamera();
              return;
            }
            if (Math.abs(deltaY) > 0.025) {
              const nextBrightness = clamp(brightnessRef.current + (-deltaY * 2.1), 0.55, 1.8);
              brightnessRef.current = nextBrightness;
              setBrightness(nextBrightness);
              gesture.y = midpoint.y;
            }
            const spread = pinchDistance / Math.max(width, 0.001);
            const nextZoom = clamp(1 + (spread - 0.28) * 2.35, 1, 3);
            zoomRef.current = nextZoom;
            setZoom(nextZoom);
            setHint(`Pinch controls · Brightness ${Math.round(nextBrightnessPercent(brightnessRef.current))}% · Zoom ${zoomRef.current.toFixed(1)}×`);
          }
          return;
        }

        pinchRef.current = null;
        if (isOpenPalm(points)) {
          palmSinceRef.current ??= now;
          setHint("Open palm detected — hold steady to capture automatically…");
          if (now - palmSinceRef.current >= 850 && now - cooldownRef.current > 2500) {
            cooldownRef.current = now;
            capturePhoto();
          }
        } else {
          palmSinceRef.current = null;
          setHint("Show an open palm to take a photo, or pinch to control the camera.");
        }
      } catch {
        setHint("Hand tracking paused. Use the shutter button to take a photo.");
      }
    };
    frameRef.current = requestAnimationFrame(scan);
    return () => {
      active = false;
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [gestureReady, cameraError]);

  const videoStyle = {
    filter: `brightness(${brightness})`,
    transform: `${facing === "user" ? "scaleX(-1) " : ""}scale(${zoom})`
  };

  return (
    <div className="camera-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="camera-dialog" role="dialog" aria-modal="true" aria-label="Nexus camera">
        <header className="camera-header">
          <div><b>NEXUS CAMERA</b><small>{resolution || "High-resolution capture"}</small></div>
          <button type="button" onClick={onClose} aria-label="Close camera"><X size={19} /></button>
        </header>
        <div className="camera-view">
          {cameraError ? <div className="camera-error"><CameraOff size={28} /><p>{cameraError}</p></div> : <video ref={videoRef} autoPlay muted playsInline className="camera-video" style={videoStyle} />}
          <div className="camera-status" aria-live="polite">{hint}</div>
        </div>
        <div className="camera-controls">
          <button type="button" className="camera-secondary" onClick={switchCamera}>
            <RefreshCw size={16} /> Flip camera
          </button>
          <button type="button" className="camera-shutter" onClick={capturePhoto} disabled={Boolean(cameraError)} aria-label="Take photo"><Camera size={22} /></button>
          <div className="camera-gesture-readout">{gestureLoading ? "Loading gestures…" : gestureReady ? `Auto gestures · ${Math.round(brightness * 100)}% · ${zoom.toFixed(1)}×` : "Manual mode"}</div>
        </div>
        <p className="camera-privacy">Open-palm capture and pinch controls run in your browser. Photos are attached only after capture. Brightness and zoom are also applied to the saved photo.</p>
      </section>
    </div>
  );
}

function nextBrightnessPercent(value: number) {
  return Math.round(value * 100);
}
