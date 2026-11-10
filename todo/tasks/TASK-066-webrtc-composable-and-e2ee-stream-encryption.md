# [TASK-066] WebRTC Real-Time Media Composable (`useWebRTC`) & Zero-Trust E2EE Stream Encryption

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/toolkit` (`composables/**`), `@katlux/providers` (`services/RequestProvider/**`, `services/EncryptionProvider/**`)
- **Related Files**:
  - `packages/katlux-toolkit/src/runtime/composables/useWebRTC.ts`
  - `packages/katlux-toolkit/src/runtime/composables/useUserMedia.ts`
  - `packages/katlux-providers/services/RequestProvider/RealtimeProvider.ts`
  - `packages/katlux-providers/services/EncryptionProvider/CWebCryptoEncryptionProvider.ts`
  - `packages/katlux-toolkit/src/runtime/components/KVideo/KVideo.vue`
- **Assignee**: Unassigned

---

## 1. Problem Statement & Motivation

Building video chat, camera streaming, and collaborative screen sharing in web applications typically requires writing extensive `RTCPeerConnection` boilerplate:
- Generating and setting local/remote SDP descriptions (Offer/Answer handshakes).
- Buffering and exchanging ICE candidates over a signaling channel.
- Handling renegotiation loops, network reconnections, and device mute/unmute state.
- Replacing tracks when toggling between camera and screen sharing.

Moreover, enterprise and privacy-sensitive applications require **Zero-Trust End-to-End Encryption (E2EE)** where intermediate media relays or SFU servers cannot decrypt or inspect live audio/video feeds.

Katlux needs a headless, ergonomic composable (`useWebRTC`) that:
1. Eliminates raw WebRTC plumbing by using `RealtimeProvider` (`[TASK-006]`) as the peer signaling transport.
2. Pipes live streams directly into `<KVideo>` (`[TASK-065]`).
3. Integrates Katlux's cryptographic suite (`CWebCryptoEncryptionProvider`) with **WebRTC Insertable Streams** for hardware-accelerated AES-256-GCM frame-level E2EE.

---

## 2. Architecture Overview

```
┌────────────────────────────────────────────────────────────────────────┐
│               UI Layer: <KGrid> + <KVideo :stream="...">               │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        useWebRTC() Composable                          │
│  - Reactive peer registry: remoteStreams, peers, connectionState       │
│  - Media controls: toggleAudio, toggleVideo, shareScreen               │
│  - Automatic onScopeDispose() track and connection cleanup            │
└───────────────┬────────────────────────────────┬───────────────────────┘
                │                                │
     [Signaling Handshake]             [Frame-Level E2EE Encryption]
                │                                │
                ▼                                ▼
┌───────────────────────────────┐ ┌──────────────────────────────────────┐
│ RealtimeProvider (TASK-006)   │ │ CWebCryptoEncryptionProvider         │
│ - WebSocket / SSE tag channel │ │ - WebRTC Insertable Streams          │
│ - Exchanging SDP Offer/Answer │ │ - Hardware AES-256-GCM frame cipher  │
│ - Exchanging ICE candidates   │ │ - Zero-knowledge media relay privacy │
└───────────────────────────────┘ └──────────────────────────────────────┘
```

---

## 3. Composable API Specification: `useWebRTC`

```ts
export interface IWebRTCOptions {
  /** RealtimeProvider instance used for WebSocket signaling */
  realtimeProvider: RealtimeProvider
  /** Unique room / channel identifier */
  roomId: string
  /** Local user identity identifier */
  userId?: string
  /** STUN/TURN ICE server configuration (defaults to public Google STUN) */
  iceServers?: RTCIceServer[]
  /** Initial video capture enabled */
  video?: boolean | MediaTrackConstraints
  /** Initial audio capture enabled */
  audio?: boolean | MediaTrackConstraints
  /** Auto-join the room upon initialization */
  autoJoin?: boolean
  /** Zero-Trust End-to-End Encryption options */
  encryption?: {
    enabled: boolean
    /** Passphrase or raw CryptoKey used to derive AES-256-GCM frame keys */
    key: string | CryptoKey | (() => string | CryptoKey)
  }
}
```

### Returned Reactive State & Methods
```ts
const {
  // Streams
  localStream,       // Ref<MediaStream | null> - Local camera / screen stream
  remoteStreams,      // Ref<Map<string, MediaStream>> - Map of peerId -> MediaStream
  peers,             // Ref<IPeerInfo[]> - Active room participants

  // Connection Telemetry
  connectionState,   // Ref<'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected'>
  error,             // Ref<Error | null>

  // Media Track Controls
  isAudioMuted,      // Ref<boolean>
  isVideoMuted,      // Ref<boolean>
  isScreenSharing,   // Ref<boolean>
  toggleAudio,       // (muted?: boolean) => boolean
  toggleVideo,       // (muted?: boolean) => boolean
  shareScreen,       // () => Promise<MediaStream>
  stopScreenShare,   // () => Promise<void>

  // Room Lifecycle
  join,              // () => Promise<void>
  leave              // () => void
} = useWebRTC(options)
```

---

## 4. End-to-End Encryption (E2EE) Architecture

### 4.1. Tier 1: Built-in Mandatory WebRTC Transport Encryption
- All WebRTC media connections natively enforce **DTLS-SRTP** encryption at the network packet level.
- Eavesdropping on local Wi-Fi, ISP transit, or public internet routing is prevented out of the box.

### 4.2. Tier 2: Zero-Trust Frame-Level E2EE (Insertable Streams)
For group calls or calls traversing media servers (SFU/MCU relays):
1. **`RTCRtpScriptTransform` / WebRTC Insertable Streams**:
   - Hooks into the browser's encoded video and audio frame pipeline before frames are packed into network RTP packets.
2. **Integration with `CWebCryptoEncryptionProvider`**:
   - Each encoded video frame payload is encrypted in a Web Worker using **AES-256-GCM** using the room's derived key.
   - A 12-byte initialization vector (IV) and authentication tag are appended to the frame envelope.
3. **Zero-Knowledge Media Relay**:
   - Relay servers only see encrypted ciphertext frames; without the client-held key, the server cannot decode video frames or audio waveforms.
   - The receiving client decrypts frames via the transform before handing them to the browser's native hardware decoder.

---

## 5. Usage Example with `<KVideo>`

```html
<template>
  <div class="video-conference">
    <!-- Local User Self-View -->
    <KPanel header="Me">
      <KVideo :stream="localStream" flipped :muted="true" />
      <KGrid gap="xs">
        <KButton size="small" @click="toggleVideo">
          {{ isVideoMuted ? 'Start Video' : 'Stop Video' }}
        </KButton>
        <KButton size="small" @click="toggleAudio">
          {{ isAudioMuted ? 'Unmute' : 'Mute' }}
        </KButton>
        <KButton size="small" @click="shareScreen">Screen Share</KButton>
        <KButton type="danger" size="small" @click="leave">Leave</KButton>
      </KGrid>
    </KPanel>

    <!-- Remote Peer Grid -->
    <KGrid columns="2" gap="md">
      <KPanel
        v-for="[peerId, stream] in remoteStreams"
        :key="peerId"
        :header="`Peer: ${peerId}`"
      >
        <KVideo :stream="stream" />
      </KPanel>
    </KGrid>
  </div>
</template>

<script setup lang="ts">
import { useRealtimeProvider, useWebRTC } from '#toolkit/composables'

const realtime = useRealtimeProvider({ url: 'wss://api.example.com/realtime' })

const {
  localStream,
  remoteStreams,
  isVideoMuted,
  isAudioMuted,
  toggleVideo,
  toggleAudio,
  shareScreen,
  leave
} = useWebRTC({
  realtimeProvider: realtime,
  roomId: 'daily-standup',
  video: true,
  audio: true,
  encryption: {
    enabled: true,
    key: 'team-secret-passphrase'
  }
})
</script>
```

---

## 6. Acceptance Criteria

- [ ] **Composable Implementation (`useWebRTC`)**:
  - Implement signaling protocol over `RealtimeProvider` for SDP offers/answers and ICE candidate trickling.
  - Support multi-peer peer connection management (`remoteStreams` registry).
  - Implement reactive media track toggling (`toggleAudio`, `toggleVideo`) without renegotiation teardown.
  - Implement seamless screen sharing via `navigator.mediaDevices.getDisplayMedia` with automatic track revert on stop.
  - Automatic cleanup of all tracks and peer connections on component unmount (`onScopeDispose`).
- [ ] **Zero-Trust E2EE Transform**:
  - Implement WebRTC Insertable Streams worker using Katlux `CWebCryptoEncryptionProvider` (AES-256-GCM).
  - Handle frame encryption/decryption pipeline with graceful fallback when E2EE is disabled.
- [ ] **Auto-Imports & Skill Sync**:
  - Register `useWebRTC` in Nuxt module auto-imports (`packages/katlux-toolkit/src/module.ts`).
  - Update `.agents/skills/katlux-providers/` and `.agents/skills/katlux-components/`.
- [ ] **Showcase & Tests**:
  - Unit tests for WebRTC signaling state machine, track toggling, and E2EE frame encryption.
  - Showcase page `/components/video-chat` demonstrating local loopback peer connection with encrypted frame validation.

