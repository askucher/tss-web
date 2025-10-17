import { useState, useEffect, useRef } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { websocketService } from "@/services/websocket";
import { Users, CheckCircle2, Loader2, AlertCircle } from "lucide-react";
import { deriveSharedKey, signMessage, verifySignature } from "@/utils/crypto";
import tssSDK from "@/integrations/tsswasm";

interface Peer {
  id: string;
  peer_id: string;
  status: string;
}

interface SigningRequest {
  id: string;
  message: string;
  status: string;
  final_signature: string | null;
}

interface Acceptance {
  peer_id: string;
  accepted: boolean;
}

const Session = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const sessionCode = searchParams.get("code");
  const peerId = searchParams.get("peer");
  const type = searchParams.get("type");

  const [sessionId, setSessionId] = useState<string>("");
  const [peers, setPeers] = useState<Peer[]>([]);
  const [derivedAddress, setDerivedAddress] = useState<string>("");
  const [isDerivingAddress, setIsDerivingAddress] = useState(false);
  const [messageToSign, setMessageToSign] = useState("");
  const [isSigning, setIsSigning] = useState(false);
  const [isSignProcessing, setIsSignProcessing] = useState(false);
  const [currentSigningRequest, setCurrentSigningRequest] = useState<SigningRequest | null>(null);
  const [acceptances, setAcceptances] = useState<Acceptance[]>([]);
  const keyShareRef = useRef<string>("");


  useEffect(() => {
    if (!sessionCode || !peerId) {
      toast.error("Missing session code or peer ID");
      navigate("/");
      return;
    }

    initializeSession();
  }, [sessionCode, peerId, type]);

  const storeKeyData = (keydata) => {
    keyShareRef.current = keydata;
  }

  const deriveAddress = async(peerList) => {

    if (peerList.length <= 3) { // Peer count should be larger than threshold
      toast.error("Peer count should be larger than threshold");
      return;
    }
    if (peerList.length > 5) {
      toast.error("Peer count should be less than 6");
      return;
    }
    setIsDerivingAddress(true);
    await tssSDK.init();

    try {
      // Generate keys
      const {address, keyData} = await tssSDK.keygenProcess(peerList.length, 3);

      console.log('Address:', address);
      console.log('keyData:', keyData);

      storeKeyData(keyData);

      setIsDerivingAddress(false);
      setDerivedAddress(address);

      websocketService.send({
        type: 'address',
        sessionCode: sessionCode!,
        peerId: peerId!,
        data: {
          address: address
        }
      });

    }
    catch(error) {
      console.log(error);
      setIsDerivingAddress(false);
    }
  }

  const initializeSession = async () => {
    setSessionId(sessionCode!);

    websocketService.on('session:created', (message) => {

      if (message.sessionCode === sessionCode && message.peerId === peerId) {
        setPeers([...peers, {
          id: message.peerId,
          peer_id: message.peerId,
          status: 'connected',
        }]);
        toast.success("Session created!");
      }
    });

    websocketService.on('peer:joined', (message) => {

      setPeers(message.peers.map(p => {
        return {
          id: p,
          peer_id: p,
          status: 'connected'
        };
      }));

      if (message.sessionCode === sessionCode && message.peerId === peerId) {
        toast.success("Session created!");
      }
    });

    websocketService.on('peer:left', (message) => {
      
      setPeers(message.peers.map(p => {
        return {
          id: p,
          peer_id: p,
          status: 'connected'
        };
      }));
    });

    websocketService.on('keygen:progress', (message) => {
      if (message.sessionCode === sessionCode) {
        deriveAddress(message.peers);
      }
    });

    // WebSocket for signing messages
    websocketService.on('address', (message) => {
      console.log('message arrived:', message);
      if (message.sessionCode === sessionCode && message.data?.address) {
      }
    });

    websocketService.on('sign:request', (message) => {
      console.log('sign request:', message.data);
      if (message.sessionCode === sessionCode) {
        setCurrentSigningRequest(message.data);
        setAcceptances([]);
        setMessageToSign(message.data.message);
      }
    });

    websocketService.on('sign:accepted', (message) => {
      if (message.sessionCode === sessionCode && message.data) {
        setAcceptances(prev => {
          const exists = prev.some(a => a.peer_id === message.data.peer_id);
          if (exists) return prev.map(a => a.peer_id === message.data.peer_id ? message.data : a);
          return [...prev, message.data];
        });
      }
    });

    websocketService.on('sign:rejected', (message) => {
      if (message.sessionCode === sessionCode) {
        console.log('rejected by ', message.from);
        setAcceptances([]);
        setCurrentSigningRequest(null);
        setMessageToSign("");
      }
    });

    websocketService.on('sign:process', (message) => {
      if (message.sessionCode === sessionCode && !isSignProcessing) {
        startSign(message.data.messageToSign, message.peers.length);
      }
    });

    websocketService.on('sign:complete', (message) => {
      if (message.sessionCode === sessionCode && message.data) {
        setIsSignProcessing(false);
        setCurrentSigningRequest(message.data);
      }
    });

    websocketService.on('sign:another', (message) => {
      if (message.sessionCode === sessionCode) {
        setCurrentSigningRequest(null);
        setMessageToSign("");
      }
    });

    websocketService.connect(sessionCode!, peerId!, type!);

    return () => {
      websocketService.disconnect();
    };
  };

  const signAnotherMessage = () => {
    setCurrentSigningRequest(null);
    setMessageToSign("");
    // Broadcast signing request to all peers
    websocketService.send({
      type: 'sign:another',
      sessionCode: sessionCode!,
      data: {}
    });
  }
  // These functions are no longer needed with WebSocket-based approach
  // State is managed through WebSocket messages
  const handleDeriveAddress = async () => {
    if (peers.length < 2) {
      toast.error("Need at least 2 peers to derive address");
      return;
    }

    setIsDerivingAddress(true);

    try {
      websocketService.send({
        type: 'keygen:progress',
        sessionCode: sessionCode!,
        peerId: peerId!,
        data: {}
      });
    } catch (error: any) {
      toast.error(`Failed to derive address: ${error.message}`);
    } finally {
      setIsDerivingAddress(false);
    }
  };

  const handleInitiateSign = async () => {
    if (!messageToSign.trim()) {
      toast.error("Please enter a message to sign");
      return;
    }

    if (!derivedAddress) {
      toast.error("Please derive address first");
      return;
    }

    setIsSigning(true);

    try {
      const request: SigningRequest = {
        id: `req-${Date.now()}`,
        message: messageToSign,
        status: "pending",
        final_signature: null,
      };

      setCurrentSigningRequest(request);
      setAcceptances([]);

      // Broadcast signing request to all peers
      websocketService.send({
        type: 'sign:request',
        sessionCode: sessionCode!,
        data: request
      });

      toast.success("Signing request created. Waiting for acceptances...");
    } catch (error: any) {
      toast.error(`Failed to create signing request: ${error.message}`);
    } finally {
      setIsSigning(false);
    }
  };

  const startSign = async(sign_message, peerCount) => {

    try {
      setIsSignProcessing(true);

      const recoverAddress = await tssSDK.signMessage(keyShareRef.current, sign_message, peerCount, 3);

      // Update request with final signature
      const completedRequest: SigningRequest = {
        ...currentSigningRequest,
        final_signature: recoverAddress,
        status: "complete",
      };

      setCurrentSigningRequest(completedRequest);

      // Broadcast completion
      websocketService.send({
        type: 'sign:complete',
        sessionCode: sessionCode!,
        data: completedRequest
      });

      setIsSignProcessing(false);
    }
    catch(error) {
      console.log(error);

      const completedRequest: SigningRequest = {
        ...currentSigningRequest,
        final_signature: "Failed",
        status: "complete",
      };

      setCurrentSigningRequest(completedRequest);

      // Broadcast completion
      websocketService.send({
        type: 'sign:complete',
        sessionCode: sessionCode!,
        data: completedRequest
      });

      toast.error('Signing Failed');
    }
  }
  
  const handleAccept = async () => {
    if (!currentSigningRequest) return;

    try {
      const acceptance: Acceptance = {
        peer_id: peerId!,
        accepted: true,
      };

      // Broadcast acceptance
      websocketService.send({
        type: 'sign:accepted',
        sessionCode: sessionCode!,
        data: acceptance
      });

      // Add to local state
      setAcceptances(prev => [...prev, acceptance]);

      toast.success("Acceptance recorded");

      // Check if all peers have accepted
      const updatedAcceptances = [...acceptances, acceptance];
      const allAccepted = updatedAcceptances.length === peers.length &&
        updatedAcceptances.every(a => a.accepted);

      if (allAccepted) {
        // All accepted, perform signing
        const peerIds = peers.map(p => p.peer_id);
        console.log('all sign accepted=>', peerIds);

        // Broadcast all-acceptance
        websocketService.send({
          type: 'sign:process',
          sessionCode: sessionCode!,
          data: {
            messageToSign: messageToSign
          }
        });
      }
    } catch (error: any) {
      toast.error(`Failed to accept: ${error.message}`);
    }
  };

  const handleReject = async () => {
    if (!currentSigningRequest) return;

    try {
      toast.info("Signing request rejected");
      setCurrentSigningRequest(null);
      setAcceptances([]);
      websocketService.send({
        type: 'sign:rejected',
        sessionCode: sessionCode!,
        data: {}
      });
    } catch (error: any) {
      toast.error(`Failed to reject: ${error.message}`);
    }
  };

  const hasAccepted = acceptances.some(a => a.peer_id === peerId && a.accepted);
  const acceptanceCount = acceptances.filter(a => a.accepted).length;
  const signinStarted = isSignProcessing;

  return (
    <div className="min-h-screen bg-background p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold bg-gradient-cyber bg-clip-text text-transparent">
              P2P Session
            </h1>
            <p className="text-muted-foreground mt-2">
              Session: <code className="text-secondary font-mono">{sessionCode}</code> • 
              Peer: <code className="text-primary font-mono ml-2">{peerId}</code>
            </p>
          </div>
        </div>

        <Card className="gradient-card border-border/50 p-6">
          <div className="flex items-center gap-3 mb-4">
            <Users className="w-6 h-6 text-primary" />
            <h3 className="text-xl font-bold">Connected Peers ({peers.length})</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {peers.map((peer) => (
              <Badge
                key={peer.id}
                variant="outline"
                className={peer.peer_id === peerId ? "border-primary text-primary" : ""}
              >
                {peer.peer_id} {peer.peer_id === peerId && "(you)"}
              </Badge>
            ))}
          </div>
        </Card>

        <Card className="gradient-card border-border/50 p-6">
          <h3 className="text-xl font-bold mb-4">Derive Shared Address</h3>
          <p className="text-sm text-muted-foreground mb-4">
            All peers must be connected before deriving the shared address
          </p>
          <Button
            onClick={handleDeriveAddress}
            disabled={isDerivingAddress || peers.length < 2 || !!derivedAddress}
            className="w-full bg-secondary hover:bg-secondary/90"
          >
            {isDerivingAddress ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Deriving...
              </>
            ) : derivedAddress ? (
              <>
                <CheckCircle2 className="mr-2 h-5 w-5" />
                Address Derived
              </>
            ) : (
              "Derive Address"
            )}
          </Button>
        </Card>

        {derivedAddress && (
          <Card className="gradient-card border-success/30 p-6">
            <div className="flex items-center gap-3 mb-3">
              <CheckCircle2 className="w-6 h-6 text-success" />
              <h3 className="text-xl font-bold">Derived Address</h3>
            </div>
            <code className="text-sm font-mono bg-code-bg p-3 rounded block break-all">
              {derivedAddress}
            </code>
          </Card>
        )}

        {derivedAddress && !currentSigningRequest && (
          <Card className="gradient-card border-border/50 p-6">
            <h3 className="text-xl font-bold mb-4">Sign Message</h3>
            <div className="space-y-4">
              <Input
                placeholder="Enter message or number to sign"
                value={messageToSign}
                onChange={(e) => setMessageToSign(e.target.value)}
                className="bg-input border-border font-mono"
              />
              <Button
                onClick={handleInitiateSign}
                disabled={isSigning || !messageToSign.trim()}
                className="w-full bg-primary hover:bg-primary/90"
              >
                {isSigning ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Initiating...
                  </>
                ) : (
                  "Initiate Signing"
                )}
              </Button>
            </div>
          </Card>
        )}

        {currentSigningRequest && currentSigningRequest.status === "pending" && (
          <Card className="gradient-card border-warning/30 p-6">
            <div className="flex items-center gap-3 mb-4">
              <AlertCircle className="w-6 h-6 text-warning" />
              <h3 className="text-xl font-bold">Signing Request</h3>
            </div>
            <div className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground mb-2">Message</p>
                <code className="text-sm font-mono bg-code-bg p-3 rounded block break-all">
                  {currentSigningRequest.message}
                </code>
              </div>
              <div>
                <p className="text-sm text-muted-foreground mb-2">
                  Acceptances ({acceptanceCount}/{peers.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {peers.map((peer) => {
                    const accepted = acceptances.some(
                      (a) => a.peer_id === peer.peer_id && a.accepted
                    );
                    return (
                      <Badge
                        key={peer.id}
                        variant={accepted ? "default" : "outline"}
                        className={accepted ? "bg-success/20 border-success text-success" : ""}
                      >
                        {peer.peer_id} {accepted && "✓"}
                      </Badge>
                    );
                  })}
                </div>
              </div>
              {!hasAccepted && (
                <div className="flex gap-3">
                  <Button
                    onClick={handleAccept}
                    className="flex-1 bg-success/90 hover:bg-success text-white border-success"
                  >
                    Accept
                  </Button>
                  <Button
                    onClick={handleReject}
                    variant="destructive"
                    className="flex-1"
                  >
                    Reject
                  </Button>
                </div>
              )}
              

              {signinStarted
                ? <div className="text-center text-muted-foreground">
                  Signing Processing... Wait some minute.
                </div>
                : (
                  hasAccepted && (
                    <div className="text-center text-muted-foreground">
                      Waiting for other peers to accept... ({acceptanceCount}/{peers.length})
                    </div>
                  )
                )
              }

              {/* {hasAccepted && (
                <div className="text-center text-muted-foreground">
                  Waiting for other peers to accept... ({acceptanceCount}/{peers.length})
                </div>
              )} */}
            </div>
          </Card>
        )}

        {currentSigningRequest && currentSigningRequest.status === "complete" && currentSigningRequest.final_signature && (
          <Card className="gradient-card border-success/30 p-6">
            <div className="flex items-center gap-3 mb-4">
              <CheckCircle2 className="w-6 h-6 text-success" />
              <h3 className="text-xl font-bold">Signature Complete</h3>
            </div>
            <div className="space-y-4">
              <div>
                <p className="text-sm text-muted-foreground mb-2">Signed Message</p>
                <code className="text-sm font-mono bg-code-bg p-3 rounded block break-all">
                  {currentSigningRequest.message}
                </code>
              </div>
              <div>
                <p className="text-sm text-muted-foreground mb-2">Signature (Transaction Hash)</p>
                <code className="text-sm font-mono bg-code-bg p-3 rounded block break-all text-success">
                  {currentSigningRequest.final_signature}
                </code>
              </div>
              <div>
                <p className="text-sm text-muted-foreground mb-2">Verified Against Address</p>
                <code className="text-sm font-mono bg-code-bg p-3 rounded block break-all">
                  {derivedAddress}
                </code>
              </div>
              <Button
                onClick={signAnotherMessage}
                className="w-full"
                variant="outline"
              >
                Sign Another Message
              </Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};

export default Session;
