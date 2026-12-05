import {
  BarVisualizer,
  LiveKitRoom,
  RoomAudioRenderer,
  useConnectionState,
  useLocalParticipant,
  useVoiceAssistant,
} from '@livekit/components-react';
import { ConnectionState } from 'livekit-client';
import { Mic, MicOff, PhoneOff, Radio, X } from 'lucide-react';
import { useState } from 'react';
import type { TestTokenResponse } from '../api/client';

interface TestCallModalProps {
  session: TestTokenResponse;
  onClose: () => void;
}

function CallStage({ onDisconnect }: { onDisconnect: () => void }) {
  const connectionState = useConnectionState();
  const { state: agentState, audioTrack } = useVoiceAssistant();
  const { isMicrophoneEnabled, localParticipant } = useLocalParticipant();
  const [toggling, setToggling] = useState(false);

  const toggleMic = async () => {
    setToggling(true);
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between text-xs text-zinc-400">
        <span className="flex items-center gap-2">
          <Radio
            className={`h-3.5 w-3.5 ${
              connectionState === ConnectionState.Connected
                ? 'text-emerald-400 animate-pulse'
                : 'text-amber-400'
            }`}
          />
          Connection: <strong className="text-zinc-200 capitalize">{connectionState}</strong>
        </span>
        <span>
          Agent state: <strong className="text-cyan-300 capitalize">{agentState}</strong>
        </span>
      </div>

      <div className="flex h-36 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900/70 px-6">
        {audioTrack ? (
          <BarVisualizer
            state={agentState}
            barCount={7}
            trackRef={audioTrack}
            className="h-24 w-full"
          />
        ) : (
          <div className="text-xs text-zinc-500">
            Waiting for worker audio track (make sure{' '}
            <code className="text-zinc-300">worker/agent_worker.py</code> is running)...
          </div>
        )}
      </div>

      <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => void toggleMic()}
          disabled={toggling}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium ${
            isMicrophoneEnabled
              ? 'border border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800'
              : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
          }`}
        >
          {isMicrophoneEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          {isMicrophoneEnabled ? 'Mute Mic' : 'Unmute Mic'}
        </button>

        <button
          type="button"
          onClick={onDisconnect}
          className="inline-flex items-center gap-2 rounded-full bg-red-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-400"
        >
          <PhoneOff className="h-4 w-4" />
          End Test Call
        </button>
      </div>
    </div>
  );
}

export function TestCallModal({ session, onClose }: TestCallModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Browser Test Call — {session.agent_name}
            </h2>
            <div className="font-mono text-[11px] text-zinc-500">{session.room_name}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <LiveKitRoom
          serverUrl={session.url}
          token={session.token}
          connect={true}
          audio={true}
          video={false}
          onDisconnected={onClose}
        >
          <RoomAudioRenderer />
          <CallStage onDisconnect={onClose} />
        </LiveKitRoom>
      </div>
    </div>
  );
}
