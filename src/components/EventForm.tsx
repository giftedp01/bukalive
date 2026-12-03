import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { CoverImage } from "@/components/CoverImage";
import { CategorySelector } from "@/components/browse/CategorySelector";
import { CountrySelector } from "@/components/browse/CountrySelector";
import { supabase } from "@/integrations/supabase/client";
import { type BukaEvent } from "@/lib/buka";
import { useAuth } from "@/lib/auth";
import { getVideoSource } from "@/lib/video";
import { STREAM_FORMATS, type StreamFormat } from "@/lib/stream-formats";

function toLocalInput(iso: string) {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    const message = error.message;
    if (typeof message === "string") return message;
  }
  return fallback;
}

export function EventForm({ event }: { event?: BukaEvent }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [title, setTitle] = useState(event?.title ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [replayUrl, setReplayUrl] = useState(event?.replay_url ?? "");
  const [bookingUrl, setBookingUrl] = useState(event?.booking_url ?? event?.book_url ?? "");
  const [categoryId, setCategoryId] = useState(event?.category_id ?? undefined);
  const [countryId, setCountryId] = useState(event?.country_id ?? "ZA");
  const [location, setLocation] = useState(event?.location ?? "");
  const [scheduledAt, setScheduledAt] = useState(
    event
      ? toLocalInput(event.scheduled_at)
      : toLocalInput(new Date(Date.now() + 86_400_000).toISOString()),
  );
  const [duration, setDuration] = useState(String(event?.duration_minutes ?? 90));
  const [price, setPrice] = useState(((event?.price_cents ?? 0) / 100).toFixed(2));
  const [eventType, setEventType] = useState<BukaEvent["event_type"]>(
    event?.event_type ?? "ticketed",
  );
  const [streamFormat, setStreamFormat] = useState<StreamFormat>(event?.stream_format ?? "standard");
  const [coverPath, setCoverPath] = useState<string | null>(event?.cover_image_url ?? null);
  const [published, setPublished] = useState(event?.is_published ?? false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const uploadCover = async (file: File) => {
    if (!user) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() ?? "jpg";
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("event-covers").upload(path, file, {
        cacheControl: "3600",
        upsert: false,
      });
      if (error) throw error;
      setCoverPath(path);
      toast.success("Cover image uploaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!categoryId || !countryId) {
      toast.error("Choose a country and category");
      return;
    }
    const normalizedReplayUrl = replayUrl.trim();
    if (normalizedReplayUrl && !getVideoSource(normalizedReplayUrl)) {
      toast.error("Enter a YouTube, Vimeo, MP4, or WebM replay link");
      return;
    }
    const normalizedBookingUrl = bookingUrl.trim();
    if (normalizedBookingUrl) {
      try {
        if (new URL(normalizedBookingUrl).protocol !== "https:") {
          throw new Error("Booking links must use HTTPS");
        }
      } catch {
        toast.error("Enter a valid HTTPS booking link");
        return;
      }
    }
    setSaving(true);
    try {
      const payload = {
        host_id: user.id,
        title,
        description,
        category_id: categoryId,
        country_id: countryId,
        location: location.trim(),
        scheduled_at: new Date(scheduledAt).toISOString(),
        duration_minutes: Number(duration) || 60,
        price_cents: eventType === "ticketed" ? Math.round(Number(price) * 100) || 0 : 0,
        currency: "ZAR",
        event_type: eventType,
        stream_format: streamFormat,
        cover_image_url: coverPath,
        replay_url: normalizedReplayUrl || null,
        booking_url: normalizedBookingUrl || null,
        is_published: published,
        status: (event?.status === "live" || event?.status === "ended"
          ? event.status
          : published
            ? "upcoming"
            : "draft") as BukaEvent["status"],
      };

      if (event) {
        const { error } = await supabase.from("events").update(payload).eq("id", event.id);
        if (error) throw error;
        toast.success("Event updated");
      } else {
        const { error } = await supabase.from("events").insert(payload);
        if (error) throw error;
        toast.success("Event created");
      }
      navigate({ to: "/host" });
    } catch (error) {
      toast.error(errorMessage(error, "Could not save the event"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="space-y-6" onSubmit={save}>
      <div className="space-y-2">
        <Label htmlFor="title">Event title</Label>
        <Input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          placeholder="Sunrise game drive in the Maasai Mara"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={5}
          placeholder="What will viewers see? Who is guiding them?"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="replay-url">Replay link</Label>
        <Input
          id="replay-url"
          type="url"
          value={replayUrl}
          onChange={(e) => setReplayUrl(e.target.value)}
          placeholder="https://…"
        />
        <p className="text-xs text-muted-foreground">
          Optional. Add a YouTube, Vimeo, MP4, or WebM link for the replay.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="booking-url">Booking link</Label>
        <Input
          id="booking-url"
          type="url"
          value={bookingUrl}
          onChange={(e) => setBookingUrl(e.target.value)}
          placeholder="https://…"
        />
        <p className="text-xs text-muted-foreground">
          Optional. Add a secure link where viewers can book this experience.
        </p>
      </div>

      <div className="space-y-2">
        <Label>Live stream format</Label>
        <RadioGroup
          value={streamFormat}
          onValueChange={(value) => setStreamFormat(value as StreamFormat)}
          className="grid gap-3 sm:grid-cols-2"
        >
          {STREAM_FORMATS.map((format) => (
            <label
              key={format.value}
              htmlFor={`stream-format-${format.value}`}
              className="flex cursor-pointer items-start gap-3 rounded-lg border p-3"
            >
              <RadioGroupItem
                id={`stream-format-${format.value}`}
                value={format.value}
                className="mt-0.5"
              />
              <span className="space-y-1 text-sm">
                <span className="block font-medium">{format.label}</span>
                <span className="block text-xs text-muted-foreground">{format.description}</span>
              </span>
            </label>
          ))}
        </RadioGroup>
        <p className="text-xs text-muted-foreground">
          Choose the layout sent by your camera or streaming software. Immersive options map a
          matching equirectangular 180° or 360° feed; they do not convert flat or differently packed
          video.
        </p>
      </div>

      <div className="space-y-4">
        <CountrySelector
          value={countryId}
          onChange={(id) => {
            if (id) setCountryId(id);
          }}
        />
        <div className="space-y-2">
          <Label htmlFor="location">City or area</Label>
          <Input
            id="location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Cape Town"
          />
        </div>
        <CategorySelector value={categoryId} onChange={setCategoryId} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="scheduledAt">Starts at</Label>
          <Input
            id="scheduledAt"
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="duration">Expected duration (minutes)</Label>
          <Input
            id="duration"
            type="number"
            min="10"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label>Event type</Label>
          <RadioGroup
            value={eventType}
            onValueChange={(value) => setEventType(value as BukaEvent["event_type"])}
            className="grid gap-3 sm:grid-cols-2"
          >
            <label
              htmlFor="event-type-ticketed"
              className="flex cursor-pointer items-start gap-3 rounded-lg border p-3"
            >
              <RadioGroupItem id="event-type-ticketed" value="ticketed" className="mt-0.5" />
              <span className="text-sm">Ticketed (viewers pay per ticket)</span>
            </label>
            <label
              htmlFor="event-type-free-ad-slot"
              className="flex cursor-pointer items-start gap-3 rounded-lg border p-3"
            >
              <RadioGroupItem
                id="event-type-free-ad-slot"
                value="free_ad_slot"
                className="mt-0.5"
              />
              <span className="text-sm">Free (I pay for visibility)</span>
            </label>
          </RadioGroup>
        </div>

        {eventType === "ticketed" ? (
          <div className="space-y-2">
            <Label htmlFor="price">Price to view (ZAR)</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                R
              </span>
              <Input
                id="price"
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="pl-7"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Label>Visibility slot</Label>
            <div className="space-y-3 rounded-lg border p-3">
              <p className="text-sm">R300 for a 30-minute slot, up to 25-30 viewers</p>
              <Button type="button" variant="outline" disabled>
                Pay for this slot
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="cover">Cover image</Label>
          <div className="flex items-center gap-3">
            <CoverImage
              path={coverPath}
              alt="Event cover preview"
              className="h-16 w-24 rounded-lg"
            />
            <Button type="button" variant="outline" asChild disabled={uploading}>
              <label className="cursor-pointer">
                <Upload className="mr-2 h-4 w-4" aria-hidden />
                {uploading ? "Uploading…" : "Upload"}
                <input
                  id="cover"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadCover(file);
                  }}
                />
              </label>
            </Button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-2xl bg-muted px-4 py-3">
        <div>
          <p className="font-medium">Published</p>
          <p className="text-sm text-muted-foreground">
            Published events appear in browse and can be purchased.
          </p>
        </div>
        <Switch checked={published} onCheckedChange={setPublished} aria-label="Publish event" />
      </div>

      <div className="flex gap-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : event ? "Save changes" : "Create event"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => navigate({ to: "/host" })}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
