ALTER TABLE public.events
  ADD COLUMN stream_format text NOT NULL DEFAULT 'standard';

ALTER TABLE public.events
  ADD CONSTRAINT events_stream_format_check
  CHECK (stream_format IN ('standard', 'mono_360', 'vr180_sbs', 'vr180_tb', '360_sbs', '360_tb'));