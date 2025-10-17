import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Zap, Users } from "lucide-react";

const Index = () => {
  const navigate = useNavigate();
  const [sessionCode, setSessionCode] = useState("");

  const [peerId, setPeerId] = useState("");

  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);

  const generateSessionCode = () => {
    return `demo-${Math.random().toString(36).substring(2, 8)}`;
  };

  const generatePeerId = () => {
    return `peer-${Math.random().toString(36).substring(2, 6)}`;
  }

  useEffect(() => {
    if (peerId == '')
      setPeerId(generatePeerId());
  }, []);

  const handleCreateSession = async () => {
    const generatedCode = generateSessionCode();
    const generatedPeerId = peerId;
    
    setIsCreating(true);

    try {
      toast.success("Session creating!");
      navigate(`/session?code=${generatedCode}&peer=${generatedPeerId}&type=create`);
    } catch (error: any) {
      toast.error(`Failed to create session: ${error.message}`);
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinSession = async () => {
    if (!sessionCode.trim() || !peerId.trim()) {
      toast.error("Please enter session code and peer ID");
      return;
    }

    setIsJoining(true);

    try {
      toast.success("Joining session...");
      navigate(`/session?code=${sessionCode}&peer=${peerId}&type=join`);
    } catch (error: any) {
      toast.error(`Failed to join session: ${error.message}`);
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="text-center space-y-4">
            <h1 className="text-5xl md:text-6xl font-bold bg-gradient-cyber bg-clip-text text-transparent">
              P2P Signature Demo
            </h1>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Distributed key generation and threshold signing with accept/reject flow
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6 mt-12">
            <Card className="gradient-card border-secondary/30 p-8">
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-secondary/20 rounded-full flex items-center justify-center">
                    <Zap className="w-6 h-6 text-secondary" />
                  </div>
                  <h2 className="text-2xl font-bold">Create Session</h2>
                </div>
                <p className="text-muted-foreground">
                  Start a new P2P session and share the code with others
                </p>
                <Button
                  onClick={handleCreateSession}
                  disabled={isCreating}
                  className="w-full bg-secondary hover:bg-secondary/90 py-6"
                >
                  {isCreating ? "Creating..." : "Create New Session"}
                </Button>
              </div>
            </Card>

            <Card className="gradient-card border-primary/30 p-8">
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-primary/20 rounded-full flex items-center justify-center">
                    <Users className="w-6 h-6 text-primary" />
                  </div>
                  <h2 className="text-2xl font-bold">Join Session</h2>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="text-sm text-muted-foreground mb-2 block">
                      Session Code
                    </label>
                    <Input
                      placeholder="demo-xxxxx"
                      value={sessionCode}
                      onChange={(e) => setSessionCode(e.target.value)}
                      className="bg-input border-border font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-sm text-muted-foreground mb-2 block">
                      Your Peer ID
                    </label>
                    <Input
                      placeholder="peer-xxxx"
                      value={peerId}
                      onChange={(e) => setPeerId(e.target.value)}
                      className="bg-input border-border font-mono"
                    />
                  </div>
                  <Button
                    onClick={handleJoinSession}
                    disabled={isJoining}
                    className="w-full bg-primary hover:bg-primary/90 py-6"
                  >
                    {isJoining ? "Joining..." : "Join Session"}
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Index;
