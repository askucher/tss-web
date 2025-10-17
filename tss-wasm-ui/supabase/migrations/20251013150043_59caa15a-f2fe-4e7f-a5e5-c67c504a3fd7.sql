-- Create table to track session peers
CREATE TABLE IF NOT EXISTS public.session_peers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_code TEXT NOT NULL,
  peer_id TEXT NOT NULL,
  connected_at TIMESTAMPTZ DEFAULT now(),
  last_heartbeat TIMESTAMPTZ DEFAULT now(),
  UNIQUE(session_code, peer_id)
);

-- Enable RLS
ALTER TABLE public.session_peers ENABLE ROW LEVEL SECURITY;

-- Allow anyone to read/write (public P2P sessions)
CREATE POLICY "Anyone can manage session peers"
  ON public.session_peers
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.session_peers;

-- Create index for faster lookups
CREATE INDEX idx_session_peers_session ON public.session_peers(session_code);
CREATE INDEX idx_session_peers_heartbeat ON public.session_peers(last_heartbeat);