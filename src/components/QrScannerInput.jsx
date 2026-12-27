"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, QrCode, Upload, XCircle } from "lucide-react";

export default function QrScannerInput({ value, onChange, onDetected }) {
  const [cameraActive, setCameraActive] = useState(false);
  const [scanMessage, setScanMessage] = useState("");
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    setScanMessage("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanMessage("Camera scanning is unavailable in this browser. Use manual batch input or QR image upload below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const scanFrame = () => {
        if (!streamRef.current || !videoRef.current || !canvasRef.current) return;
        const video = videoRef.current;
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          const canvas = canvasRef.current;
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code?.data) {
            onChange(code.data);
            onDetected?.(code.data);
            setScanMessage(`QR detected: ${code.data}`);
            stopCamera();
            return;
          }
        }
        requestAnimationFrame(scanFrame);
      };
      requestAnimationFrame(scanFrame);
    } catch {
      setScanMessage("Camera access denied or no camera detected. Use manual batch input or upload a QR image.");
      stopCamera();
    }
  };

  const handleQrImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanMessage("");
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height);
      URL.revokeObjectURL(url);
      if (code?.data) {
        onChange(code.data);
        onDetected?.(code.data);
        setScanMessage(`Decoded QR from image: ${code.data}`);
      } else {
        setScanMessage("Could not detect a QR code in that image. Enter the batch number manually.");
      }
    };
    img.src = url;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <QrCode className="h-4 w-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Enter batch number (e.g. WAR-2026-881) or paste QR payload"
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-[#0F2744] focus:outline-none focus:ring-2 focus:ring-[#0F2744]/20"
          />
        </div>
        <button
          type="button"
          onClick={cameraActive ? stopCamera : startCamera}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          {cameraActive ? (
            <>
              <XCircle className="h-4 w-4 text-red-600" />
              Stop Camera
            </>
          ) : (
            <>
              <Camera className="h-4 w-4 text-[#0F2744]" />
              Camera Scan
            </>
          )}
        </button>
        <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          <Upload className="h-4 w-4 text-[#0F2744]" />
          QR Image
          <input type="file" accept="image/*" onChange={handleQrImageUpload} className="hidden" />
        </label>
      </div>

      {cameraActive ? (
        <div className="rounded-lg border border-slate-300 bg-slate-900 p-2 max-w-sm">
          <video ref={videoRef} className="w-full rounded" muted playsInline />
          <canvas ref={canvasRef} className="hidden" />
          <p className="mt-1 text-xs text-slate-300 text-center">Point camera at medicine batch QR code</p>
        </div>
      ) : null}

      {scanMessage ? (
        <p className="text-xs font-medium text-slate-700 bg-slate-100 rounded-md px-3 py-2 border border-slate-200">
          {scanMessage}
        </p>
      ) : null}
    </div>
  );
}
