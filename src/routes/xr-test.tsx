import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { ImmersiveVideoStage } from "@/components/ImmersiveVideoStage";
import { Button } from "@/components/ui/button";
import type { StreamFormat } from "@/lib/stream-formats";

export const Route = createFileRoute("/xr-test")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Immersive viewer check — BukaLive" },
      { name: "description", content: "Internal immersive player rendering check." },
      { property: "og:title", content: "Immersive viewer check — BukaLive" },
      { property: "og:description", content: "Internal immersive player rendering check." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: XrTestPage,
});

function XrTestPage() {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [format, setFormat] = useState<StreamFormat>("360_sbs");

  useEffect(() => {
    const source = document.createElement("canvas");
    source.width = 1024;
    source.height = 512;
    const context = source.getContext("2d");
    if (!context) return;

    const paint = () => {
      const time = performance.now() / 1000;
      for (let index = 0; index < 16; index += 1) {
        const side = index < 8 ? 0 : 1;
        const hue = side === 0 ? 34 + (index % 8) * 7 : 170 + (index % 8) * 8;
        context.fillStyle = `hsl(${hue} 72% 54%)`;
        context.fillRect((index % 8) * 64 + side * 512, 0, 64, 512);
      }
      context.fillStyle = "white";
      context.font = "bold 36px sans-serif";
      context.fillText("LEFT EYE", 48, 80);
      context.fillText("RIGHT EYE", 560, 80);
      const markerX = 512 + Math.sin(time) * 180;
      context.fillStyle = "white";
      context.beginPath();
      context.arc(markerX, 256, 28, 0, Math.PI * 2);
      context.fill();
      frame = requestAnimationFrame(paint);
    };

    let frame = requestAnimationFrame(paint);
    const stream = source.captureStream(24);
    const sampleVideo = document.createElement("video");
    sampleVideo.srcObject = stream;
    sampleVideo.muted = true;
    sampleVideo.playsInline = true;
    setVideo(sampleVideo);
    void sampleVideo.play().catch(() => undefined);

    return () => {
      cancelAnimationFrame(frame);
      stream.getTracks().forEach((track) => track.stop());
      sampleVideo.pause();
      sampleVideo.srcObject = null;
    };
  }, []);

  return (
    <main className="mx-auto max-w-5xl space-y-3 px-4 py-6">
      <div className="flex flex-wrap gap-2">
        {(["360_sbs", "360_tb", "vr180_sbs", "vr180_tb", "mono_360"] as const).map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={format === value ? "secondary" : "outline"}
            onClick={() => setFormat(value)}
          >
            {value}
          </Button>
        ))}
      </div>
      <div className="aspect-video overflow-hidden rounded-xl border">
        <ImmersiveVideoStage video={video} format={format} />
      </div>
    </main>
  );
}