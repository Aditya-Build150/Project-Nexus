import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Hand, RefreshCw, X } from "lucide-react";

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

function isOpenPalm(points: HandLandmark[]) {
  if (points.length < 21) return false;
  const extended = [[8, 6], [12, 10], [16, 14], [20, 18]]
    .every(([tip, joint]) => points[tip].y < points[joint].y - 0.025);
  const dx = points[4].x - points[5].x;
  const dy = points[4].y - points[5].y;
  const thumbSpread = Math.hypot(dx, dy);
  const palmWidth = Math.hypot(points[5].x - points[17].x, points[5].y - points[17].y);
  return extended && palmWidth > 0 && thumbSpread > palmWidth * 0.35;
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
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState("");
  const [gestureReady, setGestureReady] = useState(false);
  const [gestureLoading, setGestureLoading] = useState(false);
  const [autoCapture, setAutoCapture] = useState(false);
  const [hint, setHint] = useState("Position the subject, then capture.");
  const [resolution, setResolution] = useState("");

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
        setHint("Camera ready. You can take a photo or enable palm capture.");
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

  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    landmarkerRef.current?.close();
  }, []);

  async function enablePalmCapture() {
    if (gestureReady) {
      setAutoCapture(value => !value);
      setHint(autoCapture ? "Palm capture paused." : "Show an open palm and hold it steady.");
      return;
    }
    setGestureLoading(true);
    setHint("Loading hand-gesture detection…");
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
      landmarkerRef.current = landmarker;
      setGestureReady(true);
      setAutoCapture(true);
      setHint("Show an open palm to the camera and hold it steady.");
    } catch {
      setHint("Gesture detection could not load. Manual camera capture still works; check your internet connection.");
    } finally {
      setGestureLoading(false);
    }
  }

  function capturePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight || capturedRef.current) return;
    capturedRef.current = true;
    const canvas = document.createElement("canvas");
    const maxDimension = 3840;
    const scale = Math.min(1, maxDimension / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      capturedRef.current = false;
      setHint("Could not capture this frame. Try again.");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(blob => {
      if (!blob) {
        capturedRef.current = false;
        setHint("Photo capture failed. Try again.");
        return;
      }
      const file = new File([blob], `nexus-camera-${Date.now()}.jpg`, { type: "image/jpeg" });
      onCapture(file);
      onClose();
    }, "image/jpeg", 0.96);
  }

  useEffect(() => {
    if (!autoCapture || !gestureReady) {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      palmSinceRef.current = null;
      return;
    }
    let active = true;
    const scan = (now: number) => {
      if (!active) return;
      frameRef.current = requestAnimationFrame(scan);
      const video = videoRef.current;
      const landmarker = landmarkerRef.current;
      if (!video || !landmarker || video.readyState < 2 || now - lastDetectRef.current < 140) return;
      lastDetectRef.current = now;
      try {
        const result = landmarker.detectForVideo(video, now);
        const open = result.landmarks?.some(isOpenPalm) ?? false;
        if (open) {
          palmSinceRef.current ??= now;
          setHint("Open palm detected — hold steady…");
          if (now - palmSinceRef.current >= 850 && now - cooldownRef.current > 2500) {
            cooldownRef.current = now;
            capturePhoto();
          }
        } else {
          palmSinceRef.current = null;
          setHint("Show an open palm and hold it steady to capture.");
        }
      } catch {
        setHint("Gesture detection paused. Use the shutter button to take a photo.");
        setAutoCapture(false);
      }
    };
    frameRef.current = requestAnimationFrame(scan);
    return () => {
      active = false;
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [autoCapture, gestureReady]);

  return (
    <div className="camera-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="camera-dialog" role="dialog" aria-modal="true" aria-label="Nexus camera">
        <header className="camera-header">
          <div><b>NEXUS CAMERA</b><small>{resolution || "High-resolution capture"}</small></div>
          <button type="button" onClick={onClose} aria-label="Close camera"><X size={19} /></button>
        </header>
        <div className="camera-view">
          {cameraError ? <div className="camera-error"><CameraOff size={28} /><p>{cameraError}</p></div> : <video ref={videoRef} autoPlay muted playsInline className={facing === "user" ? "camera-video mirrored" : "camera-video"} />}
          <div className="camera-status">{hint}</div>
        </div>
        <div className="camera-controls">
          <button type="button" className="camera-secondary" onClick={() => { setAutoCapture(false); setFacing(value => value === "environment" ? "user" : "environment"); setHint("Switching camera…"); }}>
            <RefreshCw size={16} /> Flip camera
          </button>
          <button type="button" className="camera-shutter" onClick={capturePhoto} disabled={Boolean(cameraError)} aria-label="Take photo"><Camera size={22} /></button>
          <button type="button" className={autoCapture ? "camera-secondary gesture-on" : "camera-secondary"} onClick={() => { void enablePalmCapture(); }} disabled={gestureLoading || Boolean(cameraError)}>
            <Hand size={16} /> {gestureLoading ? "Loading…" : autoCapture ? "Palm capture on" : "Palm capture"}
          </button>
        </div>
        <p className="camera-privacy">Camera runs only while this panel is open. Palm detection is processed in your browser; a photo is attached only after capture.</p>
      </section>
    </div>
  );
}
