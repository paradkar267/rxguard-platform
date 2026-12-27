"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, Check } from "lucide-react";

export default function QrCodeSvg({ value, label = "Scan QR Code", size = 180 }) {
  const [svgMarkup, setSvgMarkup] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (!value) return;
    QRCode.toString(String(value), {
      type: "svg",
      width: size,
      margin: 1,
      color: { dark: "#0F2744", light: "#FFFFFF" },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup("");
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="inline-flex flex-col items-center rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div
        className="rounded-lg border border-slate-100 bg-white p-2 flex items-center justify-center"
        style={{ width: size + 16, height: size + 16 }}
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
        aria-label={label}
      />
      <div className="mt-2 text-xs font-semibold text-[#0F2744] text-center">{label}</div>
      <button
        type="button"
        onClick={handleCopy}
        className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 no-print"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-teal-600" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Copied Payload" : "Copy QR Payload"}
      </button>
    </div>
  );
}
