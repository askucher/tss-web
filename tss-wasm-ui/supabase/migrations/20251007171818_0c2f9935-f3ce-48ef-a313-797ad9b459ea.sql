-- Add signing requests table for coordinated signing
CREATE TABLE public.signing_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id UUID NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  signatures JSONB DEFAULT '[]'::jsonb,
  final_signature TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.signing_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all operations on signing_requests"
ON public.signing_requests
FOR ALL
USING (true)
WITH CHECK (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.signing_requests;

-- Add acceptance tracking table
CREATE TABLE public.signature_acceptances (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  signing_request_id UUID NOT NULL,
  peer_id TEXT NOT NULL,
  accepted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(signing_request_id, peer_id)
);

ALTER TABLE public.signature_acceptances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all operations on signature_acceptances"
ON public.signature_acceptances
FOR ALL
USING (true)
WITH CHECK (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.signature_acceptances;